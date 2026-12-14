import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { DemoControls } from '@/components/app/demo-controls'
import { PageHead } from '@/components/app/page-head'
import { PersonDialog } from '@/components/app/person-dialog'
import { Outbox } from '@/components/app/tables'
import { outbox } from '@/lib/admin'
import { clock } from '@/lib/engine'
import { requireStaff } from '@/lib/session'
import { formatIst } from '@/lib/time'

export const metadata: Metadata = { title: 'Demo' }
const NUMBERS = [['0001', 'is not on WhatsApp, so SMS is used'], ['0002', 'is a wrong number'], ['0003', 'is busy twice, then works'], ['0004', 'loses the connection while sending']]

export default async function Page() {
  await requireStaff()
  if (process.env.DEMO_MODE === 'off') notFound()
  const [now, messages] = await Promise.all([clock(), outbox()])
  return (
    <>
      <PageHead title="Demo" action={<PersonDialog kind="payment" />}>Nothing here reaches a real phone or inbox. Every message lands in the list below.</PageHead>
      <section aria-labelledby="clock" className="flex flex-col gap-4 rounded-2xl border p-6">
        <div className="flex flex-col gap-1">
          <h2 id="clock" className="text-base font-semibold">Fast-forward the clock</h2>
          <p className="text-sm text-muted-foreground">It is {formatIst(now)} in India. The clock stops at every message on the way, so the result is the same as waiting.</p>
        </div>
        <DemoControls />
        <details className="text-sm">
          <summary className="w-fit cursor-pointer py-1 text-muted-foreground hover:text-foreground">Try a failure</summary>
          <p className="pt-2">In a test payment, use a 10-digit mobile that ends like this:</p>
          <ul className="flex flex-col gap-1 pt-2">
            {NUMBERS.map(([end, text]) => <li key={end}><span className="font-mono">{end}</span> {text}</li>)}
            <li>An email with the word <span className="font-mono">bounce</span> in it bounces.</li>
          </ul>
        </details>
      </section>
      <section aria-label="Outbox" className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Outbox</h2>
        <Outbox data={messages} />
      </section>
    </>
  )
}
