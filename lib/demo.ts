// Made-up students, created by really running the flow from two days ago until now.
import 'server-only'
import { pool, rows } from './db.ts'
import { advanceTo, answer, clock, enroll, login, setPaused, setup, studentApp, submitForm } from './engine.ts'
import { samplePayment } from './razorpay.ts'
import { sign } from './token.ts'
import { HOUR } from './time.ts'

const kid = (name: string, parentName: string, last4: string, email: string, studentPhone?: string) =>
  ({ name, parentName, parentPhone: `+91987650${last4}`, parentEmail: email, studentPhone })

const form = async (id: string, childName: string, grade: string) =>
  submitForm(sign('onboarding', id, (await clock()) + HOUR), { childName, grade, consent: true })

const finish = async (id: string, picks: Record<string, string>) => {
  const [{ login_code }] = await rows('select login_code from students where id = $1', [id])
  await login(login_code)
  for (const [question, value] of Object.entries(picks)) await answer(id, question, value)
  return (await studentApp(id))?.done
}
const idOf = async (name: string): Promise<string> => (await rows('select id from students where name = $1', [name]))[0].id

export async function seedDemo() {
  await pool.query('truncate students, events, messages, attempts, answers, study_logs, audit_log, settings, staff, question_sets restart identity cascade')
  await setup()
  const end = await clock()
  const at = (hoursAgo: number) => advanceTo(end - hoursAgo * HOUR)
  await pool.query('update settings set clock_offset_ms = $1', [-50 * HOUR])

  await samplePayment('pay_demo_aarav', kid('Aarav Mehta', 'Neha Mehta', '1234', 'neha@example.com', '+919876512345'))
  await enroll({ id: 'trial_demo_diya', kind: 'trial', payload: {} }, kid('Diya Nair', 'Suresh Nair', '2345', 'suresh@example.com'))
  await samplePayment('pay_demo_wrong', kid('Ishaan Gupta', 'Pooja Gupta', '0002', 'pooja@example.com')) // wrong phone number
  await at(30)
  await form(await idOf('Aarav Mehta'), 'Aarav Mehta', 'Class 11')
  await samplePayment('pay_demo_kabir', kid('Vihaan Shah', 'Rina Shah', '0001', 'rina@example.com', '+919876523456')) // not on WhatsApp, so SMS
  await at(24)
  await finish(await idOf('Aarav Mehta'), { examIntent: 'Yes', exam: 'JEE', soldSomething: 'No', help: 'Study habits' })
  await form(await idOf('Vihaan Shah'), 'Vihaan Shah', 'Class 8')
  await enroll({ id: 'trial_demo_sara', kind: 'trial', payload: {} }, kid('Sara Khan', 'Imran Khan', '3456', 'bounce@example.com')) // email bounces
  await form(await idOf('Diya Nair'), 'Diya Nair', 'Class 9') // form done, app not opened yet
  await at(8)
  await finish(await idOf('Vihaan Shah'), { soldSomething: 'Yes' })
  await samplePayment('pay_demo_anaya', kid('Anaya Iyer', 'Lakshmi Iyer', '0004', 'lakshmi@example.com', '+919876534567')) // connection lost while sending
  await samplePayment('pay_demo_nophone', { ...kid('Rohan Das', 'Mita Das', '4567', 'mita@example.com'), parentPhone: '12345' }) // unusable payment
  await enroll({ id: 'trial_demo_kiara', kind: 'trial', payload: {} }, kid('Kiara Bose', 'Arjun Bose', '5678', 'arjun@example.com'))
  await setPaused(await idOf('Kiara Bose'), true, 'Demo Admin')
  await at(0)
  await pool.query('update settings set clock_offset_ms = 0')
}
