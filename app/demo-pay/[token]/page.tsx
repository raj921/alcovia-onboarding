import { Check } from 'lucide-react'
import { notFound, redirect } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { completeDemoPayment, readDemoPayment } from '@/lib/razorpay'

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)

/** Demo checkout for payment links created without Razorpay keys. Real keys serve Razorpay's own hosted page instead, and this route 404s. */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ done?: string }>
}) {
  if (process.env.DEMO_MODE === 'off') notFound()
  const { token } = await params
  const { done } = await searchParams
  const read = readDemoPayment(token)

  async function pay() {
    'use server'
    await completeDemoPayment(token)
    redirect(`/demo-pay/${token}?done=1`)
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted p-4">
      <Card className="w-full max-w-sm py-0">
        {'error' in read ? (
          <CardContent className="flex flex-col gap-3 px-6 py-8">
            <CardTitle className="text-xl font-semibold">This payment link doesn&apos;t work</CardTitle>
            <p className="text-sm text-muted-foreground">
              {read.error === 'expired' ? 'It has expired. ' : ''}Please ask Alcovia to send a new payment link.
            </p>
          </CardContent>
        ) : done ? (
          <CardContent className="flex flex-col items-start gap-3 px-6 py-8">
            <span className="rounded-full bg-primary p-3 text-primary-foreground">
              <Check className="size-6" aria-hidden="true" />
            </span>
            <CardTitle className="text-xl font-semibold">Payment captured (demo)</CardTitle>
            <p className="text-sm text-muted-foreground">
              Thank you! We&apos;ve sent the onboarding form link to the parent by phone and email.
              Fill that in and {read.person.name.split(' ')[0]} can start right away.
            </p>
          </CardContent>
        ) : (
          <>
            <CardHeader className="px-6 pt-6">
              <CardTitle className="text-xl font-semibold">Complete payment</CardTitle>
              <p className="text-sm text-muted-foreground">Demo checkout — no real money moves.</p>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 px-6 pb-6">
              <dl className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Student</dt><dd className="font-medium">{read.person.name}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Parent</dt><dd className="font-medium">{read.person.parentName}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Mobile</dt><dd className="font-medium">{read.person.parentPhone}</dd></div>
                <div className="flex justify-between gap-4 border-t pt-2"><dt className="text-muted-foreground">Amount</dt><dd className="font-semibold">{inr(read.amount)}</dd></div>
              </dl>
              <form action={pay}>
                <Button type="submit" className="h-12 w-full text-base">Pay {inr(read.amount)} (demo)</Button>
              </form>
              <p className="text-center text-xs text-muted-foreground">This is a stand-in checkout used until Razorpay keys are configured.</p>
            </CardContent>
          </>
        )}
      </Card>
    </main>
  )
}
