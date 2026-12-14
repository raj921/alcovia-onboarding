export type Stage = 'form' | 'install' | 'questions' | 'active'
export const STAGES: Record<Stage, string> = { form: 'Waiting for form', install: 'Waiting for first login', questions: 'Answering questions', active: 'Active' }

export type Tone = 'good' | 'bad' | 'warn' | 'wait' | 'off'
export const STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Scheduled', tone: 'wait' },
  sending: { label: 'Sending', tone: 'wait' },
  sent: { label: 'Sent', tone: 'wait' },
  delivered: { label: 'Delivered', tone: 'good' },
  failed: { label: 'Failed', tone: 'bad' },
  unknown: { label: 'Not sure', tone: 'warn' },
  cancelled: { label: 'Not needed', tone: 'off' },
}
export const CHANNELS: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' }
export const ROLES: Record<string, string> = { parent: 'Parent', student: 'Student', cro: 'CRO' }

export type Attempt = { channel: string; status: string; error: string | null }

export type MessageRow = {
  id: number; studentId: string; student: string; label: string; role: string; to: string; channel: string; status: string; at: string; atMs: number
  subject: string | null; body: string | null; error: string | null; attempts: Attempt[]; canResend: boolean
}

export type StudentRow = { id: string; name: string; parent: string; cro: string; source: string; stage: Stage; waitedMs: number; waited: string; paused: boolean; stuck: boolean }

/** "3 d 4 h", "5 h" or "12 min". */
export function ago(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours} h` : `${Math.floor(hours / 24)} d ${hours % 24} h`
}
