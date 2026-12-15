import 'server-only'
import { randomUUID } from 'node:crypto'
import { appUrl, enroll, rejectEvent, type Person } from './engine.ts'
import { person } from './people.ts'
import { HOUR } from './time.ts'
import { hmac, same, signData, verifyData } from './token.ts'

function secret() {
  const value = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!value) throw new Error('RAZORPAY_WEBHOOK_SECRET must be set')
  return value
}
export const signPayment = (raw: string) => hmac(raw, secret())

/**
 * 200 means "we have it, do not send it again". The payment ID is the event ID, so repeats change nothing.
 * A genuine payment with details we cannot use is kept for staff: money arrived, so it must never disappear.
 */
export async function receivePayment(raw: string, signature: string): Promise<{ status: number; result: string }> {
  if (!same(signature, signPayment(raw))) return { status: 401, result: 'bad_signature' }
  let event: { event?: string; payload?: { payment?: { entity?: Record<string, unknown> } } }
  try { event = JSON.parse(raw) } catch { return { status: 400, result: 'not_json' } }
  if (event.event !== 'payment.captured') return { status: 200, result: 'ignored' }
  const payment = event.payload?.payment?.entity
  if (typeof payment?.id !== 'string') return { status: 400, result: 'no_payment_id' }

  const notes = (payment.notes ?? {}) as Record<string, unknown>
  const p = person({ name: notes.student_name, parentName: notes.parent_name, studentPhone: notes.student_phone, parentPhone: payment.contact, parentEmail: payment.email })
  if ('error' in p) {
    await rejectEvent(payment.id, 'payment', event, p.error)
    return { status: 200, result: 'needs_attention' }
  }
  return { status: 200, result: (await enroll({ id: payment.id, kind: 'payment', payload: event }, p)).result }
}

export const paymentLinkLive = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)

export type PaymentLink = { url: string; demo: boolean }

/**
 * A payment link for the parent. With Razorpay keys this is a real hosted
 * payment page (the webhook above then enrols the student); without keys
 * it is our demo checkout page, which completes through the same signed
 * path. Notes carry the student/parent details the webhook needs.
 */
export async function createPaymentLink(p: Person, amountInr: number): Promise<PaymentLink> {
  if (paymentLinkLive()) {
    const response = await fetch('https://api.razorpay.com/v1/payment_links', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')}`,
      },
      body: JSON.stringify({
        amount: Math.round(amountInr * 100),
        currency: 'INR',
        reference_id: `alcovia_${randomUUID()}`,
        description: `Alcovia onboarding - ${p.name}`,
        customer: { name: p.parentName, contact: p.parentPhone, email: p.parentEmail },
        notify: { sms: true, email: true },
        reminder_enable: true,
        callback_url: `${appUrl()}/login`,
        callback_method: 'get',
        notes: { student_name: p.name, parent_name: p.parentName, ...(p.studentPhone ? { student_phone: p.studentPhone } : {}) },
      }),
    })
    if (!response.ok) throw new Error(`Razorpay payment link failed (${response.status})`)
    const body = (await response.json()) as { short_url?: string }
    if (!body.short_url) throw new Error('Razorpay payment link failed (no URL returned)')
    return { url: body.short_url, demo: false }
  }
  const token = signData({ person: p, amount: amountInr }, Date.now() + 7 * 24 * HOUR)
  return { url: `${appUrl()}/demo-pay/${token}`, demo: true }
}

export function readDemoPayment(token: string): { person: Person; amount: number } | { error: 'invalid' | 'expired' } {
  if (paymentLinkLive()) return { error: 'invalid' }
  const verified = verifyData<{ person: Person; amount: number }>(token)
  if ('error' in verified) return verified
  const p = person(verified.data.person as unknown as Record<string, unknown>)
  if ('error' in p) return { error: 'invalid' }
  return { person: p, amount: verified.data.amount }
}

/** Demo checkout button: the same signed payment path, with a payment ID derived from the link so a double-click enrols once. */
export async function completeDemoPayment(token: string): Promise<string> {
  const read = readDemoPayment(token)
  if ('error' in read) return read.error
  const { result } = await samplePayment(`pay_demo_${hmac(token).slice(0, 24)}`, read.person)
  return result === 'duplicate_event' ? 'duplicate' : result
}

/** The same signed request Razorpay would make, for the demo page and the sample data. */
export function samplePayment(id: string, p: { name: string; parentName: string; parentPhone: string; parentEmail: string; studentPhone?: string }) {
  const raw = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id, contact: p.parentPhone, email: p.parentEmail, notes: { student_name: p.name, parent_name: p.parentName, student_phone: p.studentPhone } } } },
  })
  return receivePayment(raw, signPayment(raw))
}
