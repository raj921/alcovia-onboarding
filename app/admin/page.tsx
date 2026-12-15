import { ArrowRight, CircleCheck } from 'lucide-react'
import Link from 'next/link'
import { ActionButton } from '@/components/app/action-button'
import { PageHead } from '@/components/app/page-head'
import { PersonDialog } from '@/components/app/person-dialog'
import { StudentsTable } from '@/components/app/tables'
import { NumberTicker } from '@/components/motion/number-ticker'
import { buttonVariants } from '@/components/ui/button'
import { attention, pipeline } from '@/lib/admin'
import { STAGES } from '@/lib/labels'
import { requireStaff } from '@/lib/session'
import { resolve, runTimer } from './actions'

export default async function Page() {
  await requireStaff()
  const students = await pipeline()
  const problems = await attention(students)
  return (
    <>
      <PageHead title="Students" action={<div className="flex flex-wrap gap-2"><PersonDialog kind="trial" /><PersonDialog kind="payment" /></div>}>Where every student is, and who needs a person.</PageHead>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">
        {Object.entries(STAGES).map(([stage, label]) => (
          <div key={stage} className="flex flex-col gap-1 bg-background p-4">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="font-heading text-2xl font-semibold"><NumberTicker value={students.filter((s) => s.stage === stage).length} /></dd>
          </div>
        ))}
      </dl>

      <section id="attention" aria-labelledby="attention-title" className="scroll-mt-32 flex flex-col gap-3">
        <h2 id="attention-title" className="text-base font-semibold">Needs attention ({problems.length})</h2>
        {problems.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl border p-4 text-sm"><CircleCheck className="size-4 text-success" aria-hidden /> Nothing failed and nobody is stuck.</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-2xl border">
            {problems.map((p) => (
              <li key={p.key} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4">
                <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
                  <p className="text-sm font-medium">{p.title}</p>
                  {p.detail.map((line) => <p key={line} className="text-sm text-muted-foreground">{line}</p>)}
                </div>
                {p.student ? <Link href={`/admin/students/${p.student}`} className={buttonVariants({ variant: 'outline' })}>Open <ArrowRight /></Link>
                  : p.event ? <ActionButton variant="outline" action={resolve.bind(null, 'event', p.event)}>Mark as handled</ActionButton>
                  : <ActionButton variant="outline" action={runTimer}>Run it now</ActionButton>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="All students"><StudentsTable data={students} /></section>
    </>
  )
}
