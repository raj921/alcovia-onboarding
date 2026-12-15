'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { settingsProblems, TEMPLATES, type Settings, type TemplateKey } from '@/lib/defaults'
import { seedDemo } from '@/lib/demo'
import * as engine from '@/lib/engine'
import { problems, type QuestionSet } from '@/lib/onboarding'
import { person } from '@/lib/people'
import { createPaymentLink, paymentLinkLive } from '@/lib/razorpay'
import { requireStaff } from '@/lib/session'
import { formatIst, HOUR } from '@/lib/time'

export type Result = { ok: boolean; message: string; link?: string }
const done = (message: string): Result => {
  revalidatePath('/admin', 'layout')
  return { ok: true, message }
}
const no = (message: string): Result => ({ ok: false, message })
const sendSoon = () => after(() => engine.tick())

export async function addStudent(kind: 'trial' | 'payment', request: string, form: FormData): Promise<Result> {
  // Payment links are a real staff action once Razorpay keys exist; the demo checkout stays behind DEMO_MODE.
  const staff = await (kind === 'trial' || paymentLinkLive() ? requireStaff() : requireDemo())
  const p = person(Object.fromEntries(form))
  if ('error' in p) return no(p.error)
  if (kind === 'payment') {
    const amount = Number(form.get('amount'))
    if (!Number.isFinite(amount) || amount < 1 || amount > 1_000_000) return no('Enter an amount between ₹1 and ₹10,00,000.')
    let link
    try {
      link = await createPaymentLink(p, amount)
    } catch {
      return no('Could not create the payment link. Check the Razorpay keys and try again.')
    }
    return {
      ...done(link.demo ? `Demo payment link created for ${p.name}. Open it to simulate the payment.` : `Payment link created for ${p.name}. Send it to the parent.`),
      link: link.url,
    }
  }
  const result = (await engine.enroll({ id: `trial_${request}`, kind, payload: { by: staff.name } }, p)).result
  sendSoon()
  if (result !== 'started') return done(`${p.name} is already in onboarding, so nothing was started twice.`)
  return done(`${p.name} started a free trial.`)
}

export async function setPaused(id: string, paused: boolean): Promise<Result> {
  await engine.setPaused(id, paused, (await requireStaff()).name)
  if (!paused) sendSoon()
  return done(paused ? 'Messages are paused.' : 'Messages are on again.')
}
export async function resend(messageId: number, request: string): Promise<Result> {
  const staff = await requireStaff()
  if (!(await engine.resend(messageId, request, staff.name))) return no('The student has moved on, so this message is out of date.')
  sendSoon()
  return done('Added to the queue. It goes out in sending hours.')
}
export async function resolve(kind: 'student' | 'event', id: string): Promise<Result> {
  await engine.resolve(kind, id, (await requireStaff()).name)
  return done('Marked as handled.')
}
export async function updateContact(id: string, _: Result | null, form: FormData): Promise<Result> {
  const staff = await requireStaff()
  const p = person({ name: '-', parentName: '-', ...Object.fromEntries(form) })
  if ('error' in p) return no(p.error)
  return (await engine.updateContact(id, p, staff.name)) ? done('Contact details saved.') : no('This parent already has a student with the same name.')
}

export async function saveSettings(input: Settings): Promise<Result> {
  const staff = await requireStaff()
  // Rebuilt from known names, so a changed request cannot add anything else.
  const templates = Object.fromEntries(Object.keys(TEMPLATES).map((k) => [k, { subject: String(input.templates?.[k as TemplateKey]?.subject ?? ''), body: String(input.templates?.[k as TemplateKey]?.body ?? '') }])) as Settings['templates']
  const { intervalHours, maxReminders, openHour, closeHour, stuckHours, logHour, quietDays } = input
  const settings = { intervalHours, maxReminders, openHour, closeHour, stuckHours, logHour, quietDays, templates }
  const [problem] = settingsProblems(settings)
  if (problem) return no(problem)
  await engine.saveSettings(settings, staff.name)
  return done('Saved. Reminders already planned now follow the new times.')
}
export async function saveQuestions(set: QuestionSet): Promise<Result> {
  const staff = await requireStaff()
  let found: string[]
  try { found = problems(set) } catch { return no('The question list could not be read.') }
  if (found.length) return no(found[0])
  const version = await engine.saveQuestions(set, staff.name)
  return done(`Saved as version ${version}. Students who log in from now on get it.`)
}

// ---------- Demo ----------

/** These move the clock or erase students, so DEMO_MODE=off switches them off for real use. */
async function requireDemo() {
  if (process.env.DEMO_MODE === 'off') throw new Error('Demo controls are switched off')
  return requireStaff()
}

export async function fastForward(by: 'next' | number): Promise<Result> {
  await requireDemo()
  if (by === 'next') {
    const at = await engine.advanceToNext()
    return at ? done(`It is now ${formatIst(at)}.`) : done('Nothing is planned, so the clock did not move.')
  }
  if (by !== 4 && by !== 24) return no('Choose 4 hours or 1 day.')
  const target = (await engine.clock()) + by * HOUR
  return (await engine.advanceTo(target)) ? done(`It is now ${formatIst(target)}.`) : no('That was a lot of messages. Press again to continue.')
}
export async function runTimer(): Promise<Result> {
  await requireDemo()
  const sent = await engine.tick()
  return done(sent ? `Sent ${sent} ${sent === 1 ? 'message' : 'messages'}.` : 'The timer ran. Nothing was due.')
}
export async function resetDemo(): Promise<Result> {
  await requireDemo()
  await seedDemo()
  return done('The sample students are back, and the clock shows the real time.')
}
