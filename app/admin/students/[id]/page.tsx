import { ArrowLeft, ExternalLink, Mail, MessageCircle, Pause, Play, Smartphone } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ActionButton } from '@/components/app/action-button'
import { ContactForm } from '@/components/app/contact-form'
import { PageHead } from '@/components/app/page-head'
import { Attempts, MessageBody } from '@/components/app/tables'
import { StatusBadge } from '@/components/spectrumui/status-badge'
import { studentDetail } from '@/lib/admin'
import { STAGES, STATUS, type Stage } from '@/lib/labels'
import { requireStaff } from '@/lib/session'
import { resend, resolve, setPaused, updateContact } from '../../actions'

export const metadata: Metadata = { title: 'Student' }

const LinkRow = ({ label, href, note }: { label: string; href: string; note: string }) => (
  <div className="flex flex-col gap-1">
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-primary underline underline-offset-4">
      {label} <ExternalLink aria-hidden="true" className="size-4" />
    </a>
    <p className="break-all font-mono text-xs text-muted-foreground">{href}</p>
    <p className="text-muted-foreground">{note}</p>
  </div>
)
const ICONS: Record<string, typeof Mail> = { Email: Mail, WhatsApp: MessageCircle, SMS: Smartphone }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff()
  const detail = await studentDetail((await params).id)
  if (!detail) notFound()
  const { student: s, waited, history, next, open, answers, links } = detail
  return (
    <>
      <div className="flex flex-col gap-4">
        <Link href="/admin" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All students</Link>
        <PageHead title={s.name} action={
          <div className="flex flex-wrap gap-2">
            {open && <ActionButton variant="outline" size="lg" action={resolve.bind(null, 'student', s.id)}>Mark problems as handled</ActionButton>}
            <ActionButton size="lg" variant={s.paused_at ? 'default' : 'outline'} action={setPaused.bind(null, s.id, !s.paused_at)}>
              {s.paused_at ? <><Play /> Resume messages</> : <><Pause /> Pause messages</>}
            </ActionButton>
          </div>
        }>{STAGES[s.stage as Stage]} for {waited}{s.paused_at && '. Messages are paused.'}</PageHead>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_20rem]">
        <section className="flex min-w-0 flex-col gap-6">
          {next.length > 0 && !s.paused_at && (
            <div className="flex flex-col gap-3">
              <h2 className="text-base font-semibold">Next</h2>
              <ul className="divide-y rounded-2xl border">
                {next.map((m) => <li key={m.id} className="flex flex-wrap justify-between gap-2 p-4 text-sm"><span>{m.role}: {m.label} by {m.channel}</span><span className="text-muted-foreground tabular-nums">{m.at}</span></li>)}
              </ul>
            </div>
          )}
          <div className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">History</h2>
            <ol className="flex flex-col gap-6 border-l pl-6">
              {history.map((item) => {
                if (item.kind === 'note') return (
                  <li key={item.key} className="relative flex flex-col gap-1 text-sm before:absolute before:top-1.5 before:-left-6 before:size-2 before:-translate-x-1/2 before:rounded-full before:bg-foreground">
                    <span className="font-medium">{item.text}{item.by && ` (${item.by})`}</span><span className="text-xs text-muted-foreground">{item.at}</span>
                  </li>
                )
                const m = item.message
                const Icon = ICONS[m.channel]
                return (
                  <li key={item.key} className="relative flex flex-col gap-2 text-sm">
                    <span className="absolute -left-6 flex size-6 -translate-x-1/2 items-center justify-center rounded-full border bg-background"><Icon className="size-3.5" aria-label={m.channel} /></span>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-medium">{m.role}: {m.label}</span>
                      <StatusBadge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</StatusBadge>
                      <span className="text-xs text-muted-foreground">{m.at}</span>
                    </div>
                    {m.attempts.length > 1 || m.error ? <Attempts list={m.attempts} /> : null}
                    <div className="flex flex-wrap items-start gap-2">
                      {m.body && <details className="min-w-0 flex-1"><summary className="w-fit cursor-pointer py-1.5 text-muted-foreground hover:text-foreground">Read message</summary><div className="pt-2"><MessageBody message={m} /></div></details>}
                      {m.canResend && <ActionButton size="sm" variant={m.status === 'failed' || m.status === 'unknown' ? 'secondary' : 'ghost'} action={resend.bind(null, m.id)}>Send again</ActionButton>}
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>

        <aside className="flex flex-col gap-6 rounded-2xl border p-6 lg:sticky lg:top-24">
          <h2 className="text-base font-semibold">Details</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm [&_dd]:text-right [&_dt]:text-muted-foreground">
            <dt>Parent</dt><dd>{s.parent_name}</dd>
            <dt>Came from</dt><dd>{s.source === 'payment' ? 'Payment' : 'Free trial'}</dd>
            <dt>CRO</dt><dd>{s.cro}</dd>
            {s.grade && <><dt>Class</dt><dd>{s.grade}</dd></>}
            {s.login_code && <><dt>Login code</dt><dd className="font-mono">{s.login_code}</dd></>}
          </dl>
          {(links.form || links.login) && (
            <div className="flex flex-col gap-3 border-t pt-6 text-sm">
              {links.form && <LinkRow label="Parent form link" href={links.form} note="The parent fills this in. Then the login code is created." />}
              {links.login && <LinkRow label="Student login link" href={links.login} note="The code is filled in. The student only presses Log in." />}
            </div>
          )}
          {answers.length > 0 && (
            <dl className="flex flex-col gap-3 border-t pt-6 text-sm">
              {answers.map((a) => <div key={a.question} className="flex flex-col gap-0.5"><dt className="text-muted-foreground">{a.question}</dt><dd>{a.value}</dd></div>)}
            </dl>
          )}
          <ContactForm key={s.parent_phone + s.parent_email + s.student_phone} contact={{ parentPhone: s.parent_phone, parentEmail: s.parent_email, studentPhone: s.student_phone ?? '' }} action={updateContact.bind(null, s.id)} />
        </aside>
      </div>
    </>
  )
}
