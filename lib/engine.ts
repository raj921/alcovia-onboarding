import 'server-only'
import { randomInt } from 'node:crypto'
import { pool, rows, tx, type Db, type Row } from './db.ts'
import { QUESTIONS, SETTINGS, STAFF, DEMO_PASSWORD, type Settings, type TemplateKey } from './defaults.ts'
import { answerQuestion, isComplete, pruneAnswers, visibleQuestions, type Answers, type QuestionSet } from './onboarding.ts'
import { daysBetween, HOUR, istDay, istTime, isOpen, MINUTE, nextOpen } from './time.ts'
import { hashPassword, sign, verify } from './token.ts'
import { canRepeat, mockSend, type Channel, type Send, type SendResult } from './provider.ts'

const LINK_DAYS = 7
const MAX_TRIES = 3
const BATCH = 10
const SEND_TIMEOUT = 10_000
const PHONE: Channel[] = ['whatsapp', 'sms']
const EMAIL: Channel[] = ['email']
const PHONE_THEN_EMAIL: Channel[] = [...PHONE, ...EMAIL]
const EMAIL_THEN_PHONE: Channel[] = [...EMAIL, ...PHONE]

export const appUrl = () =>
  process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')

// One place builds the links, so messages and the admin page always match.
export const formLink = (id: string, now: number) => `${appUrl()}/form/${sign('onboarding', id, now + LINK_DAYS * 24 * HOUR)}`
export const loginLink = (code: string) => `${appUrl()}/login?code=${code}`

// ---------- Clock and settings ----------

export async function setup() {
  await pool.query('insert into settings (id, data) values (1, $1) on conflict do nothing', [SETTINGS])
  for (const s of STAFF) {
    await pool.query('insert into staff (name, email, phone, role, password_hash) values ($1, $2, $3, $4, $5) on conflict do nothing',
      [s.name, s.email, s.phone, s.role, s.role === 'admin' ? await hashPassword(process.env.ADMIN_PASSWORD ?? DEMO_PASSWORD) : null])
  }
  await pool.query('insert into question_sets (data) select $1 where not exists (select 1 from question_sets)', [QUESTIONS])
}

/** "Now" for the whole system: the database clock plus the demo fast-forward. */
export async function clock(db: Db = pool): Promise<number> {
  const [r] = await rows('select floor(extract(epoch from clock_timestamp()) * 1000)::bigint + clock_offset_ms as now from settings', [], db)
  return r.now
}
export async function getSettings(db: Db = pool): Promise<Settings> {
  const [r] = await rows('select data from settings', [], db)
  return { ...SETTINGS, ...r.data, templates: { ...SETTINGS.templates, ...r.data.templates } }
}
const context = async (db: Db = pool) => ({ now: await clock(db), settings: await getSettings(db) })

// ---------- Queueing ----------

type NewMessage = {
  key: string; student: string; template: TemplateKey; role: 'parent' | 'student' | 'cro'; channels: Channel[]
  at: number; stage?: string; round?: number; base?: number; logDay?: string; manual?: boolean
}

/** Safe to call any number of times: the unique key decides whether the message is new. */
async function enqueue(db: Db, settings: Settings, m: NewMessage) {
  const { rowCount } = await db.query(
    `insert into messages (key, student_id, template, stage, log_day, round, role, channels, manual, base_at, wanted_at, due_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) on conflict (key) do nothing`,
    [m.key, m.student, m.template, m.stage ?? null, m.logDay ?? null, m.round ?? 0, m.role, m.channels, m.manual ?? false,
      m.base ? new Date(m.base) : null, new Date(m.at), new Date(nextOpen(m.at, settings))])
  return rowCount === 1
}

// ---------- Stage 1 and 2: enrol ----------

export type Person = { name: string; parentName: string; parentPhone: string; parentEmail: string; studentPhone?: string }
export type Enrolled = { result: 'started' | 'duplicate_event' | 'already_enrolled'; studentId: string | null }

/** Payments and trials both come through here, so they behave the same. */
export const enroll = (event: { id: string; kind: 'payment' | 'trial'; payload: unknown }, person: Person) =>
  tx(async (db): Promise<Enrolled> => {
    const { now, settings } = await context(db)
    const { rowCount: isNew } = await db.query(
      'insert into events (id, kind, payload, received_at) values ($1, $2, $3, $4) on conflict do nothing',
      [event.id, event.kind, JSON.stringify(event.payload), new Date(now)])
    if (!isNew) {
      const [seen] = await rows('select student_id from events where id = $1', [event.id], db)
      return { result: 'duplicate_event', studentId: seen.student_id }
    }
    const nameKey = person.name.trim().toLowerCase().replace(/\s+/g, ' ')
    const [created] = await rows(
      `insert into students (name, name_key, student_phone, parent_name, parent_phone, parent_email, source, enrolled_at, cro_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8,
         (select st.id from staff st left join students s on s.cro_id = st.id where st.role = 'cro' group by st.id order by count(s.id), st.id limit 1))
       on conflict (parent_phone, name_key) do nothing returning id`,
      [person.name.trim(), nameKey, person.studentPhone ?? null, person.parentName.trim(), person.parentPhone, person.parentEmail, event.kind, new Date(now)], db)
    const id: string = created?.id ??
      (await rows('select id from students where parent_phone = $1 and name_key = $2', [person.parentPhone, nameKey], db))[0].id
    await db.query('update events set student_id = $2 where id = $1', [event.id, id])
    if (!created) {
      if (event.kind === 'payment') await db.query("update students set source = 'payment' where id = $1", [id])
      return { result: 'already_enrolled', studentId: id }
    }
    const base = { student: id, at: now }
    await enqueue(db, settings, { ...base, key: `${id}:form:0:parent:phone`, template: 'form_link', role: 'parent', channels: PHONE, stage: 'form' })
    await enqueue(db, settings, { ...base, key: `${id}:form:0:parent:email`, template: 'form_link', role: 'parent', channels: EMAIL, stage: 'form' })
    await enqueue(db, settings, { ...base, key: `${id}:new:cro`, template: 'cro_new', role: 'cro', channels: EMAIL_THEN_PHONE })
    return { result: 'started', studentId: id }
  })

/** A payment we cannot use is kept and shown to staff. Answering with an error would only make the gateway retry it. */
export async function rejectEvent(id: string, kind: string, payload: unknown, error: string) {
  await pool.query('insert into events (id, kind, payload, error, received_at) values ($1, $2, $3, $4, $5) on conflict do nothing',
    [id, kind, JSON.stringify(payload), error, new Date(await clock())])
}

// ---------- Stage 2 to 4: form and first login ----------

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O or 1/I/L, so a code is easy to read aloud
const newCode = () => Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('')

export async function openForm(token: string) {
  const check = verify('onboarding', token, await clock())
  if ('error' in check) return { state: check.error } as const
  const [s] = await rows('select name, parent_name, student_phone, form_submitted_at from students where id = $1', [check.id])
  if (!s) return { state: 'invalid' } as const
  if (s.form_submitted_at) return { state: 'done' } as const
  return { state: 'open', student: s.name as string, parent: s.parent_name as string, studentPhone: s.student_phone as string | null } as const
}

export type ParentForm = { childName: string; grade: string; studentPhone?: string; consent: boolean }

/** One transaction: the form, the login code and the app link are all saved, or none of them are. */
export async function submitForm(token: string, form: ParentForm) {
  const check = verify('onboarding', token, await clock())
  if ('error' in check) return { state: check.error } as const
  if (!form.consent) return { state: 'no_consent' } as const
  return tx(async (db) => {
    const { now, settings } = await context(db)
    const { rowCount } = await db.query(
      `update students set form_submitted_at = $2, consent_at = $2, name = $3, grade = $4, student_phone = coalesce($5, student_phone), login_code = $6
       where id = $1 and form_submitted_at is null`,
      [check.id, new Date(now), form.childName, form.grade, form.studentPhone ?? null, newCode()])
    if (rowCount) await queueInstall(db, settings, check.id, 0, now)
    return { state: 'done' } as const
  })
}

async function queueInstall(db: Db, settings: Settings, id: string, round: number, at: number, base?: number) {
  const [s] = await rows('select student_phone from students where id = $1', [id], db)
  const m = { student: id, template: round ? 'install_reminder' : 'install_link', stage: 'install', round, at, base } as const
  await enqueue(db, settings, { ...m, key: `${id}:install:${round}:parent:phone`, role: 'parent', channels: PHONE_THEN_EMAIL })
  if (s.student_phone) await enqueue(db, settings, { ...m, key: `${id}:install:${round}:student:phone`, role: 'student', channels: PHONE })
}

/** An installed app cannot report itself, so the first login is the proof that it is installed. */
export const login = (code: string) =>
  tx(async (db) => {
    const [s] = await rows('select id, grade, first_login_at from students where login_code = $1 for update', [code.trim().toUpperCase()], db)
    if (!s) return null
    if (s.first_login_at) return s.id as string
    const [set] = await rows('select version, data from question_sets order by version desc limit 1', [], db)
    await db.query('update students set first_login_at = $2, question_version = $3 where id = $1', [s.id, new Date(await clock(db)), set.version])
    // The parent already told us the class, so the student is not asked again.
    const known = (set.data as QuestionSet).questions.find((q) => q.id === 'class' && q.options.includes(s.grade))
    if (known) await db.query("insert into answers (student_id, question_id, value) values ($1, 'class', $2)", [s.id, s.grade])
    return s.id as string
  })

// ---------- Stage 5: questions ----------

export async function studentApp(id: string, db: Db = pool) {
  const [s] = await rows(
    `select s.name, s.onboarded_at, q.data as set, coalesce((select jsonb_object_agg(a.question_id, a.value) from answers a where a.student_id = s.id), '{}') as answers
     from students s join question_sets q on q.version = s.question_version where s.id = $1`, [id], db)
  if (!s) return null
  const [log] = await rows('select note from study_logs where student_id = $1 and day = $2', [id, istDay(await clock(db))], db)
  return { name: s.name as string, done: Boolean(s.onboarded_at), set: s.set as QuestionSet, answers: s.answers as Answers, log: (log?.note as string) ?? null }
}

/** Only a question the rules allow can be answered. Changing an answer removes the later answers it makes untrue. */
export const answer = (id: string, questionId: string, value: string) =>
  tx(async (db) => {
    await db.query('select 1 from students where id = $1 for update', [id])
    const state = await studentApp(id, db)
    if (!state || state.done) return false
    const kept = pruneAnswers(state.answers, state.set)
    if (!visibleQuestions(kept, state.set).some((q) => q.id === questionId && q.options.includes(value))) return false
    const next = answerQuestion(kept, questionId, value, state.set)
    await db.query('delete from answers where student_id = $1', [id])
    await db.query('insert into answers (student_id, question_id, value) select $1, key, value from jsonb_each_text($2)', [id, next])
    if (isComplete(next, state.set)) await db.query('update students set onboarded_at = $2 where id = $1', [id, new Date(await clock(db))])
    return true
  })

export async function addStudyLog(id: string, note: string) {
  await pool.query('insert into study_logs (student_id, day, note) values ($1, $2, $3) on conflict (student_id, day) do update set note = excluded.note',
    [id, istDay(await clock()), note])
}

// ---------- Planning: decide the next message for every student ----------

async function plan() {
  const { now, settings } = await context()
  // A message whose reason has gone is cancelled, for example a form reminder after the form is done.
  await pool.query(
    `update messages m set status = 'cancelled' from student_stage s
     where m.student_id = s.id and m.status = 'pending' and not m.manual
       and ((m.stage is not null and m.stage <> s.stage) or exists (select 1 from study_logs l where l.student_id = s.id and l.day = m.log_day))`)

  // Stage 3 and 4: one round at a time. The next is planned only after the last finished, so downtime never causes a burst.
  const waiting = await rows(
    `select s.id, s.stage, max(m.round) as round, max(coalesce(m.sent_at, m.due_at)) as last
     from student_stage s join messages m on m.student_id = s.id and m.stage = s.stage and not m.manual
     where s.stage in ('form', 'install') and s.paused_at is null
     group by s.id, s.stage
     having not bool_or(m.status in ('pending', 'sending')) and not bool_or(m.template like '%escalate')`)
  for (const w of waiting) {
    const base = w.last.getTime()
    const round = w.round + 1
    const at = base + settings.intervalHours * HOUR
    const m = { student: w.id, stage: w.stage, round, at, base }
    await tx(async (db) => {
      if (round > settings.maxReminders) {
        await enqueue(db, settings, { ...m, round: w.round, key: `${w.id}:${w.stage}:escalate`, template: `${w.stage as 'form' | 'install'}_escalate`, role: 'cro', channels: EMAIL_THEN_PHONE })
        return
      }
      await enqueue(db, settings, { ...m, key: `${w.id}:${w.stage}:${round}:cro`, template: `cro_${w.stage as 'form' | 'install'}_reminder`, role: 'cro', channels: EMAIL_THEN_PHONE })
      if (w.stage === 'install') return queueInstall(db, settings, w.id, round, at, base)
      await enqueue(db, settings, { ...m, key: `${w.id}:form:${round}:parent:phone`, template: 'form_reminder', role: 'parent', channels: PHONE })
      await enqueue(db, settings, { ...m, key: `${w.id}:form:${round}:parent:email`, template: 'form_reminder', role: 'parent', channels: EMAIL })
    })
  }

  // Stage 6: plan the next daily study-log check. It is cancelled if the log arrives first.
  const today = istDay(now)
  const beforeCheck = now < istTime(today, settings.logHour)
  const active = await rows(
    `with a as (
       select s.id, s.onboarded_at, s.student_phone, (select max(day) from study_logs l where l.student_id = s.id) as last_log,
         case when $2 and not exists (select 1 from study_logs l where l.student_id = s.id and l.day = $1) then $1::date else $1::date + 1 end as day
       from students s where s.onboarded_at is not null and s.paused_at is null)
     select * from a where not exists (select 1 from messages m where m.student_id = a.id and m.log_day = a.day and not m.manual)`, [today, beforeCheck])
  for (const s of active) {
    const last: string = [s.last_log, istDay(s.onboarded_at.getTime())].filter(Boolean).sort().at(-1)
    const at = istTime(s.day, settings.logHour)
    await tx(async (db) => {
      const m = { student: s.id, logDay: s.day }
      if (s.student_phone) await enqueue(db, settings, { ...m, key: `${s.id}:log:${s.day}:student`, template: 'log_student', role: 'student', channels: PHONE, at })
      await enqueue(db, settings, { ...m, key: `${s.id}:log:${s.day}:parent`, template: 'log_parent', role: 'parent', channels: PHONE_THEN_EMAIL, at: at + HOUR })
      const missed = daysBetween(last, s.day)
      if (missed >= settings.quietDays) // once for each quiet spell, because the key holds the last active day
        await enqueue(db, settings, { ...m, key: `${s.id}:quiet:${last}`, template: 'log_escalate', role: 'cro', channels: EMAIL_THEN_PHONE, at: at + 1.5 * HOUR, round: missed })
    })
  }
}

// ---------- Sending ----------

/** A worker that stopped mid-send leaves an expired lock. Repeat only when a second copy is impossible. */
async function recover() {
  const stuck = await rows(
    `select m.id, m.channels[m.channel_ix + 1] as channel, (select a.id from attempts a where a.message_id = m.id and a.status = 'started' limit 1) as attempt
     from messages m where m.status = 'sending' and m.locked_until < now()`)
  for (const m of stuck) await tx(async (db) => {
    if (m.attempt && !canRepeat(m.channel)) {
      await db.query("update attempts set status = 'unknown', error = 'Server stopped while sending' where id = $1", [m.attempt])
      await db.query("update messages set status = 'unknown', last_error = 'Server stopped while sending. It may have arrived.' where id = $1 and status = 'sending' and locked_until < now()", [m.id])
      return
    }
    if (m.attempt) await db.query("update attempts set status = 'unknown', error = 'Server stopped while sending. Safe to repeat.' where id = $1", [m.attempt])
    await db.query("update messages set status = 'pending', tries = greatest(tries - 1, 0), locked_until = null where id = $1 and status = 'sending' and locked_until < now()", [m.id])
  })
}

/** Takes due messages for two minutes. SKIP LOCKED means two workers can never take the same one. */
async function claim(): Promise<Row[]> {
  const { now, settings } = await context()
  if (!isOpen(now, settings)) {
    // Overdue at night, for example after downtime: move to the morning so the panel shows the real time.
    await pool.query("update messages set due_at = $2 where status = 'pending' and due_at < $1", [new Date(now), new Date(nextOpen(now, settings))])
    return []
  }
  return rows(
    `with due as (
       select m.id from messages m join student_stage s on s.id = m.student_id
       where m.status = 'pending' and m.due_at <= $1 and (s.paused_at is null or m.manual) and (m.stage is null or m.stage = s.stage)
       order by m.due_at, m.id limit ${BATCH} for update of m skip locked)
     update messages m set status = 'sending', tries = tries + 1, locked_until = now() + interval '2 minutes'
     from due where m.id = due.id returning m.*`, [new Date(now)])
}

async function deliver(m: Row, send: Send) {
  const { now, settings } = await context()
  const channel: Channel = m.channels[m.channel_ix]
  const [s] = await rows('select s.*, c.name as cro_name, c.email as cro_email, c.phone as cro_phone from students s join staff c on c.id = s.cro_id where s.id = $1', [m.student_id])
  const phone = { parent: s.parent_phone, student: s.student_phone, cro: s.cro_phone }[m.role as NewMessage['role']]
  const email = { parent: s.parent_email, student: null, cro: s.cro_email }[m.role as NewMessage['role']]
  const to: string | null = channel === 'email' ? email : phone
  const values: Record<string, string> = {
    student: s.name, parent: s.parent_name, parentPhone: s.parent_phone, cro: s.cro_name, code: s.login_code ?? '', round: String(m.round), days: String(m.round),
    link: m.role === 'cro' ? `${appUrl()}/admin/students/${s.id}`
      : m.stage === 'form' ? formLink(s.id, now)
      : m.stage === 'install' ? loginLink(s.login_code)
      : `${appUrl()}/app`,
  }
  const fill = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (whole, name) => values[name] ?? whole)
  const template = settings.templates[m.template as TemplateKey]
  const [subject, body] = [fill(template.subject), fill(template.body)]

  // Written before the send, so a crash after this line is visible as "started".
  const [attempt] = await rows("insert into attempts (message_id, channel, address, status, at) values ($1, $2, $3, 'started', $4) returning id", [m.id, channel, to, new Date(now)])
  let result: SendResult
  if (!to) result = { kind: 'permanent', error: 'No address for this channel' }
  else {
    const timeout = new Promise<SendResult>((r) => setTimeout(r, SEND_TIMEOUT, { kind: 'unknown', error: 'No answer from the provider' }).unref())
    result = await Promise.race([timeout, send({ ref: attempt.id, idempotencyKey: `${m.key}:${channel}`, channel, to, subject, body, attempt: m.tries })
      .catch((e: Error): SendResult => ({ kind: 'unknown', error: e.message }))])
    if (result.kind === 'unknown' && canRepeat(channel)) result = { kind: 'temporary', error: result.error }
  }

  await tx(async (db) => {
    const at = new Date(await clock(db))
    await db.query('update attempts set status = $2, error = $3 where id = $1',
      [attempt.id, { accepted: 'accepted', unknown: 'unknown', temporary: 'failed', permanent: 'failed' }[result.kind], result.kind === 'accepted' ? null : result.error])
    await db.query('update messages set subject = $2, body = $3 where id = $1', [m.id, subject, body])
    if (result.kind === 'accepted') await db.query("update messages set status = 'sent', sent_at = $2, locked_until = null, last_error = null where id = $1", [m.id, at])
    else if (result.kind === 'unknown') await db.query("update messages set status = 'unknown', sent_at = $2, locked_until = null, last_error = $3 where id = $1", [m.id, at, `${result.error}. It may have arrived.`])
    else await failed(db, m, result.error, result.kind === 'temporary')
  })
  if (result.kind === 'accepted' && result.receipt) await receipt(attempt.id, result.receipt, result.error)
}

/** Retry the same channel, then the next channel, then show it to staff. */
async function failed(db: Db, m: Row, error: string, canRetry: boolean) {
  const { now, settings } = await context(db)
  const retry = canRetry && m.tries < MAX_TRIES
  const next = !retry && m.channel_ix + 1 < m.channels.length
  if (!retry && !next) {
    await db.query("update messages set status = 'failed', last_error = $2, locked_until = null where id = $1", [m.id, error])
    return
  }
  // 1 then 4 minutes, plus up to 30 random seconds so retries do not all arrive together.
  const wait = retry ? m.tries ** 2 * MINUTE + randomInt(30_000) : 0
  await db.query(
    `update messages set status = 'pending', last_error = $2, locked_until = null, due_at = $3, channel_ix = $4, tries = $5, sent_at = null where id = $1`,
    [m.id, error, new Date(nextOpen(now + wait, settings)), m.channel_ix + (next ? 1 : 0), next ? 0 : m.tries])
}

/** Delivery reports can repeat or arrive late. Only the first report for an accepted attempt changes anything. */
export const receipt = (ref: string, status: 'delivered' | 'failed', error?: string) =>
  tx(async (db) => {
    const [a] = await rows("update attempts set status = $2, error = $3 where id = $1 and status in ('accepted', 'unknown') returning message_id", [ref, status, error ?? null], db)
    if (!a) return false
    const [m] = await rows("select * from messages where id = $1 and status in ('sent', 'unknown') for update", [a.message_id], db)
    if (!m) return false
    if (status === 'delivered') await db.query("update messages set status = 'delivered', sent_at = coalesce(sent_at, $2), delivered_at = $2, last_error = null where id = $1", [m.id, new Date(await clock(db))])
    else await failed(db, m, error ?? 'Not delivered', false)
    return true
  })

/** One run of the timer. Missing a run loses nothing, because everything due is still in the table. */
export async function tick(send: Send = mockSend, budget = 25_000) {
  const stop = Date.now() + budget
  let sent = 0
  await recover()
  while (Date.now() < stop) {
    await plan()
    const batch = await claim()
    if (!batch.length) break
    await Promise.all(batch.map((m) => deliver(m, send)))
    sent += batch.length
  }
  await pool.query('update settings set last_tick_at = now()')
  return sent
}

// ---------- Demo clock ----------

const setOffset = (target: number) =>
  pool.query('update settings set clock_offset_ms = greatest(clock_offset_ms, $1::bigint - floor(extract(epoch from clock_timestamp()) * 1000)::bigint)', [target])

const nextDue = async () => {
  const [r] = await rows(
    `select min(m.due_at) as at from messages m join students s on s.id = m.student_id
     where m.status = 'pending' and (s.paused_at is null or m.manual)`)
  return r.at ? (r.at as Date).getTime() : null
}

/** Stops at every due message on the way, so the result is the same as really waiting. */
export async function advanceTo(target: number, send: Send = mockSend, budget = 40_000) {
  const stop = Date.now() + budget
  await tick(send)
  while (Date.now() < stop) {
    const due = await nextDue()
    if (due === null || due > target) {
      await setOffset(target)
      await tick(send)
      return true
    }
    await setOffset(due)
    await tick(send)
  }
  return false
}
export async function advanceToNext(send: Send = mockSend) {
  await tick(send)
  const due = await nextDue()
  if (due === null) return null
  await setOffset(due)
  await tick(send)
  return due
}

// ---------- Staff actions ----------

const audit = async (actor: string, action: string, detail: string, student: string | null, db: Db) =>
  db.query('insert into audit_log (actor, action, detail, student_id, at) values ($1, $2, $3, $4, $5)', [actor, action, detail, student, new Date(await clock(db))])

export const setPaused = (id: string, paused: boolean, by: string) =>
  tx(async (db) => {
    const { rowCount } = await db.query('update students set paused_at = $2 where id = $1 and (paused_at is null) = $3', [id, paused ? new Date(await clock(db)) : null, paused])
    if (rowCount) await audit(by, paused ? 'Paused messages' : 'Resumed messages', '', id, db)
  })

/** `request` comes from the button, so a double click still sends one copy. Quiet hours still apply. */
export const resend = (messageId: number, request: string, by: string) =>
  tx(async (db) => {
    const { now, settings } = await context(db)
    const [m] = await rows('select m.*, s.stage as now_stage from messages m join student_stage s on s.id = m.student_id where m.id = $1', [messageId], db)
    if (!m || (m.stage && m.stage !== m.now_stage)) return false
    const isNew = await enqueue(db, settings, {
      key: `manual:${request}`, student: m.student_id, template: m.template, role: m.role, channels: m.channels, at: now, stage: m.stage ?? undefined, round: m.round, manual: true,
    })
    await db.query('update messages set resolved_at = $2 where id = $1 and resolved_at is null', [messageId, new Date(now)])
    if (isNew) await audit(by, 'Sent a message again', m.template, m.student_id, db)
    return true
  })

/** Staff have dealt with it (for example by calling), so it leaves the "needs attention" list. */
export const resolve = (kind: 'student' | 'event', id: string, by: string) =>
  tx(async (db) => {
    const now = new Date(await clock(db))
    const { rowCount } = kind === 'event'
      ? await db.query('update events set resolved_at = $2 where id = $1 and error is not null and resolved_at is null', [id, now])
      : await db.query("update messages set resolved_at = $2 where student_id = $1 and resolved_at is null and (status in ('failed', 'unknown') or template like '%escalate')", [id, now])
    if (rowCount) await audit(by, 'Marked as handled', kind === 'event' ? id : '', kind === 'student' ? id : null, db)
  })

/** Fixes a wrong number or a bounced email. False: this parent already has a student with the same name. */
export const updateContact = (id: string, c: { parentPhone: string; parentEmail: string; studentPhone?: string }, by: string) =>
  tx(async (db) => {
    const { rowCount } = await db.query(
      `update students s set parent_phone = $2, parent_email = $3, student_phone = $4
       where id = $1 and not exists (select 1 from students o where o.id <> s.id and o.parent_phone = $2 and o.name_key = s.name_key)`,
      [id, c.parentPhone, c.parentEmail, c.studentPhone ?? null])
    if (rowCount) await audit(by, 'Changed contact details', '', id, db)
    return rowCount === 1
  })

/** Reminders already planned move to match the new interval and quiet hours. */
export const saveSettings = (settings: Settings, by: string) =>
  tx(async (db) => {
    await db.query('update settings set data = $1', [settings])
    for (const m of await rows("select id, base_at, wanted_at from messages where status = 'pending' for update", [], db)) {
      const wanted = m.base_at ? m.base_at.getTime() + settings.intervalHours * HOUR : m.wanted_at.getTime()
      await db.query('update messages set wanted_at = $2, due_at = $3 where id = $1', [m.id, new Date(wanted), new Date(nextOpen(wanted, settings))])
    }
    await audit(by, 'Changed settings', `every ${settings.intervalHours} h, at most ${settings.maxReminders}, ${settings.openHour}:00 to ${settings.closeHour}:00`, null, db)
  })

/** Students who already started keep the version they started with. */
export const saveQuestions = (set: QuestionSet, by: string) =>
  tx(async (db) => {
    const [r] = await rows('insert into question_sets (data) values ($1) returning version', [set], db)
    await audit(by, 'Changed questions', `version ${r.version}`, null, db)
    return r.version as number
  })

/** True while under the limit. Counts real time, not demo time. */
export async function allow(key: string, max: number, seconds: number) {
  const slot = Math.floor(Date.now() / 1000 / seconds)
  const [r] = await rows('insert into rate_limits values ($1, $2, 1) on conflict (key, slot) do update set hits = rate_limits.hits + 1 returning hits', [key, slot])
  if (r.hits === 1) await pool.query('delete from rate_limits where key = $1 and slot < $2', [key, slot])
  return r.hits <= max
}
