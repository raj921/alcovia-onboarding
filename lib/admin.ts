import 'server-only'
import { rows, type Row } from './db.ts'
import { TEMPLATES, type TemplateKey } from './defaults.ts'
import { clock, formLink, getSettings, loginLink } from './engine.ts'
import { ago, CHANNELS, ROLES, STAGES, type MessageRow, type StudentRow } from './labels.ts'

export type { Attempt, MessageRow, StudentRow } from './labels.ts'
import { formatIst, HOUR, MINUTE } from './time.ts'

const ESCALATED = "(m.template like '%escalate' and m.status <> 'cancelled' and m.resolved_at is null and (m.stage is null or m.stage = s.stage))"

export async function pipeline() {
  const [now, { stuckHours }] = await Promise.all([clock(), getSettings()])
  const list = await rows('select s.*, c.name as cro from student_stage s join staff c on c.id = s.cro_id order by s.enrolled_at desc')
  return list.map((s): StudentRow => {
    const waitedMs = now - s.since.getTime()
    return {
      id: s.id, name: s.name, parent: s.parent_name, cro: s.cro, source: s.source === 'payment' ? 'Payment' : 'Free trial', stage: s.stage,
      waitedMs, waited: ago(waitedMs), paused: Boolean(s.paused_at), stuck: s.stage !== 'active' && !s.paused_at && waitedMs >= stuckHours * HOUR,
    }
  })
}

export type Problem = { key: string; student: string | null; title: string; detail: string[]; event?: string }

/** One line per student, so ten failed copies of one wrong number are one job, not ten. */
export async function attention(students: StudentRow[]): Promise<Problem[]> {
  const [bad, events, [timer]] = await Promise.all([
    rows(`select s.id, array_agg(distinct m.last_error) filter (where m.status in ('failed', 'unknown') and m.resolved_at is null) as errors,
            count(*) filter (where m.status in ('failed', 'unknown') and m.resolved_at is null)::int as failed, bool_or(${ESCALATED}) as call
          from messages m join student_stage s on s.id = m.student_id where (m.status in ('failed', 'unknown') and m.resolved_at is null) or ${ESCALATED} group by s.id`),
    rows('select id, error, received_at from events where error is not null and resolved_at is null order by received_at'),
    rows('select last_tick_at from settings'),
  ])
  const byId = new Map(bad.map((b) => [b.id, b]))
  const out: Problem[] = []
  const silent = timer.last_tick_at ? Date.now() - timer.last_tick_at.getTime() : Infinity
  if (silent > 10 * MINUTE) out.push({ key: 'timer', student: null, title: 'The message timer has stopped', detail: [timer.last_tick_at ? `It last ran ${ago(silent)} ago. Nothing is lost: due messages go out when it runs again.` : 'It has not run yet.'] })
  for (const e of events) out.push({ key: e.id, student: null, event: e.id, title: `Payment ${e.id} could not start onboarding`, detail: [e.error, `Received ${formatIst(e.received_at)}`] })
  for (const s of students) {
    const b = byId.get(s.id)
    const detail = [
      ...(b?.call ? ['No answer to our reminders. Please call the parent.'] : []),
      ...(b?.failed ? [`${b.failed} ${b.failed === 1 ? 'message' : 'messages'} did not get through: ${b.errors.join(', ')}`] : []),
      ...(s.stuck ? [`${STAGES[s.stage]} for ${s.waited}`] : []),
    ]
    if (detail.length) out.push({ key: s.id, student: s.id, title: s.name, detail })
  }
  return out
}



const MESSAGES = `select m.*, s.name as student, s.stage as now_stage, coalesce(a.list, '[]') as attempts, a.address
  from messages m join student_stage s on s.id = m.student_id
  left join lateral (select jsonb_agg(jsonb_build_object('channel', channel, 'status', status, 'error', error) order by at, id) as list,
    (array_agg(address order by at desc))[1] as address from attempts where message_id = m.id) a on true`

const toMessage = (m: Row): MessageRow => {
  const at: Date = m.status === 'pending' ? m.due_at : (m.sent_at ?? m.due_at)
  return {
    id: m.id, studentId: m.student_id, student: m.student, label: TEMPLATES[m.template as TemplateKey].label.replace(/^.*?: /, ''), role: ROLES[m.role], to: m.address ?? '',
    channel: CHANNELS[m.channels[m.channel_ix]], status: m.status, at: formatIst(at), atMs: at.getTime(), subject: m.subject, body: m.body, error: m.last_error, attempts: m.attempts,
    canResend: ['sent', 'delivered', 'failed', 'unknown'].includes(m.status) && (!m.stage || m.stage === m.now_stage),
  }
}

/** The outbox: what really went out, newest first, then what is planned. */
export const outbox = async () =>
  (await rows(`${MESSAGES} where m.status <> 'cancelled' order by (m.status = 'pending'), coalesce(m.sent_at, m.due_at) desc, m.id desc limit 300`)).map(toMessage)

export type TimelineItem = { key: string; at: string; atMs: number } & ({ kind: 'message'; message: MessageRow } | { kind: 'note'; text: string; by?: string })

export async function studentDetail(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  const [student] = await rows('select s.*, c.name as cro, c.phone as cro_phone from student_stage s join staff c on c.id = s.cro_id where s.id = $1', [id])
  if (!student) return null
  const [now, messages, log, answers, [{ open }]] = await Promise.all([
    clock(),
    rows(`${MESSAGES} where m.student_id = $1 and m.status <> 'cancelled'`, [id]).then((r) => r.map(toMessage)),
    rows('select * from audit_log where student_id = $1', [id]),
    rows<{ question: string; value: string }>(`select q.value->>'text' as question, a.value from answers a join students s on s.id = a.student_id join question_sets v on v.version = s.question_version
      cross join lateral jsonb_array_elements(v.data->'questions') with ordinality q(value, place) where a.student_id = $1 and q.value->>'id' = a.question_id order by q.place`, [id]),
    rows(`select exists (select 1 from messages m join student_stage s on s.id = m.student_id where s.id = $1 and ((m.status in ('failed', 'unknown') and m.resolved_at is null) or ${ESCALATED})) as open`, [id]),
  ])
  const note = (text: string, at: Date | null, by?: string): TimelineItem[] => (at ? [{ kind: 'note', key: text + at.getTime(), text, by, at: formatIst(at), atMs: at.getTime() }] : [])
  const history: TimelineItem[] = [
    ...note(`${student.source === 'payment' ? 'Payment' : 'Free trial'} started onboarding`, student.enrolled_at),
    ...note('Parent finished the form', student.form_submitted_at),
    ...note('Student logged in for the first time', student.first_login_at),
    ...note('Student finished the questions', student.onboarded_at),
    ...log.flatMap((l) => note(l.action, l.at, l.actor)),
    ...messages.filter((m) => m.status !== 'pending').map((message): TimelineItem => ({ kind: 'message', key: `m${message.id}`, message, at: message.at, atMs: message.atMs })),
  ].sort((a, b) => b.atMs - a.atMs)
  return {
    student, waited: ago(now - student.since.getTime()), history, answers,
    links: {
      form: student.stage === 'form' ? formLink(student.id, now) : null,
      login: student.login_code ? loginLink(student.login_code) : null,
    },
    next: messages.filter((m) => m.status === 'pending').sort((a, b) => a.atMs - b.atMs),
    open: open as boolean,
  }
}
