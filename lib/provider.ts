export type Channel = 'whatsapp' | 'sms' | 'email'
export type Outgoing = { ref: string; idempotencyKey: string; channel: Channel; to: string; subject: string; body: string; attempt: number }
export type SendResult =
  | { kind: 'accepted'; receipt?: 'delivered' | 'failed'; error?: string }
  | { kind: 'temporary' | 'permanent' | 'unknown'; error: string }
export type Send = (message: Outgoing) => Promise<SendResult>

/** Email providers accept an idempotency key, so a repeat is safe. WhatsApp and SMS are treated as not safe to repeat. */
export const canRepeat = (channel: Channel) => channel === 'email'

/** Stand-in for WhatsApp, SMS and email. Special endings make each failure easy to show. */
export const mockSend: Send = async ({ channel, to, attempt }) => {
  if (channel === 'email') {
    if (to.includes('bounce')) return { kind: 'accepted', receipt: 'failed', error: 'Email bounced: mailbox does not exist' }
  } else if (to.endsWith('0002')) return { kind: 'permanent', error: 'Invalid number' }
  else if (to.endsWith('0001') && channel === 'whatsapp') return { kind: 'permanent', error: 'This number is not on WhatsApp' }
  else if (to.endsWith('0003') && attempt < 3) return { kind: 'temporary', error: 'Provider is busy' }
  else if (to.endsWith('0004')) return { kind: 'unknown', error: 'Connection lost while sending' }
  return { kind: 'accepted', receipt: 'delivered' }
}
