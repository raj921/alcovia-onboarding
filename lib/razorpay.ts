import 'server-only'
import { enroll, rejectEvent } from './engine.ts'
import { person } from './people.ts'
import { hmac, same } from './token.ts'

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

/** The same signed request Razorpay would make, for the demo page and the sample data. */
export function samplePayment(id: string, p: { name: string; parentName: string; parentPhone: string; parentEmail: string; studentPhone?: string }) {
  const raw = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id, contact: p.parentPhone, email: p.parentEmail, notes: { student_name: p.name, parent_name: p.parentName, student_phone: p.studentPhone } } } },
  })
  return receivePayment(raw, signPayment(raw))
}
