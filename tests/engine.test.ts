// Runs against a real Postgres, because the locks and unique keys are what is being tested.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, beforeEach, test } from 'node:test'

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://localhost:5432/alcovia_test'
process.env.APP_SECRET = 'test-secret-that-is-long-enough-123456'
process.env.RAZORPAY_WEBHOOK_SECRET = 'test-razorpay-secret'
if (!new URL(process.env.DATABASE_URL).pathname.endsWith('_test')) throw new Error('These tests erase the database, so its name must end in _test')
const { pool, rows } = await import('../lib/db.ts')
const e = await import('../lib/engine.ts')
const { HOUR, istTime, istHour } = await import('../lib/time.ts')
const { mockSend } = await import('../lib/provider.ts')
const { receivePayment, samplePayment, signPayment } = await import('../lib/razorpay.ts')
const { nextQuestion } = await import('../lib/onboarding.ts')
type Send = import('../lib/provider.ts').Send
type Outgoing = import('../lib/provider.ts').Outgoing

const TENAM = istTime('2030-01-07', 10)
const kid = (over = {}) => ({ name: 'Mira', parentName: 'Neha', parentPhone: '+919876543210', parentEmail: 'neha@example.com', studentPhone: '+919876543211', ...over })
let n = 0
const pay = (over = {}, id = `pay_${++n}`) => e.enroll({ id, kind: 'payment', payload: {} }, kid(over))
const setClock = (t: number) => pool.query('update settings set clock_offset_ms = $1::bigint - floor(extract(epoch from clock_timestamp()) * 1000)::bigint', [t])
const messages = (where = 'true') => rows(`select * from messages where ${where} order by id`)
const recorder = () => {
  const sent: Outgoing[] = []
  const send: Send = async (m) => { sent.push(m); return mockSend(m) }
  return { sent, send }
}
const token = async (send = recorder()) => { await e.tick(send.send); return send.sent.find((m) => m.body.includes('/form/'))!.body.split('/form/')[1].trim() }
const FORM = { childName: 'Mira', grade: 'Class 10', consent: true }
const finishForm = async () => e.submitForm(await token(), FORM)
const ask = async (id: string) => { const s = (await e.studentApp(id))!; return nextQuestion(s.answers, s.set) }
const onboard = async () => {
  const { studentId } = await pay()
  await finishForm()
  const [s] = await rows('select login_code from students where id = $1', [studentId])
  const id = (await e.login(s.login_code))!
  for (let q = await ask(id); q; q = await ask(id)) await e.answer(id, q.id, q.options[0])
  return id
}

before(async () => {
  await pool.query('drop schema public cascade; create schema public')
  await pool.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'))
})
beforeEach(async () => {
  await pool.query('truncate students, events, messages, attempts, settings, staff, question_sets, rate_limits restart identity cascade')
  await e.setup()
  await setClock(TENAM)
})
after(() => pool.end())

test('the same webhook 20 times at once starts one onboarding', async () => {
  const results = await Promise.all(Array.from({ length: 20 }, () => pay({}, 'same')))
  assert.equal(results.filter((r) => r.result === 'started').length, 1)
  assert.equal((await rows('select 1 from students')).length, 1)
  assert.equal((await messages()).length, 3)
})
test('a trial and then a payment for the same child is one onboarding', async () => {
  await e.enroll({ id: 'trial_1', kind: 'trial', payload: {} }, kid())
  const r = await pay({ name: '  MIRA ' })
  assert.equal(r.result, 'already_enrolled')
  assert.equal((await messages()).length, 3)
  assert.equal((await rows('select source from students'))[0].source, 'payment')
})
test('trial and payment queue exactly the same messages', async () => {
  const shape = async () => (await messages()).map((m) => [m.template, m.role, m.channels.join()])
  await pay(); const a = await shape()
  await pool.query('truncate students cascade')
  await e.enroll({ id: 't', kind: 'trial', payload: {} }, kid())
  assert.deepEqual(await shape(), a)
})
test('the form link goes to phone and email, and the CRO is told', async () => {
  await pay(); const r = recorder(); await e.tick(r.send)
  assert.deepEqual(r.sent.map((m) => [m.channel, m.to]).sort(), [['email', 'asha.cro@example.com'], ['email', 'neha@example.com'], ['whatsapp', '+919876543210']])
})
test('eight workers at once send each message once', async () => {
  for (let i = 0; i < 15; i++) await pay({ name: `Kid ${i}` })
  const r = recorder()
  await Promise.all(Array.from({ length: 8 }, () => e.tick(r.send)))
  assert.equal(r.sent.length, 45)
  assert.equal(new Set(r.sent.map((m) => m.idempotencyKey)).size, 45)
})
test('reminders go every 4 hours, and one due at 10 PM goes out at 8 AM', async () => {
  await setClock(istTime('2030-01-07', 14)); await pay(); const r = recorder(); await e.tick(r.send)
  await e.advanceTo(istTime('2030-01-07', 19), r.send)
  assert.equal((await messages("status = 'pending'"))[0].due_at.getTime(), istTime('2030-01-08', 8)) // staff see the real time, not 10 PM
  await e.advanceTo(istTime('2030-01-08', 9), r.send)
  const reminders = await messages("template = 'form_reminder' and channels[1] = 'whatsapp' and status = 'delivered'")
  assert.equal(reminders.length, 2)
  assert.equal(Math.round(istHour(reminders[0].wanted_at.getTime())), 18)
  assert.equal(Math.round(istHour(reminders[1].wanted_at.getTime())), 22)
  assert.equal(reminders[1].due_at.getTime(), istTime('2030-01-08', 8))
  assert.ok(reminders[1].sent_at.getTime() - istTime('2030-01-08', 8) < 60_000)
})
test('INVARIANT nothing is ever sent at night, over a whole week', async () => {
  await setClock(istTime('2030-01-07', 23)); await pay(); await pay({ name: 'Busy', parentPhone: '+919876500003' })
  await e.advanceTo(istTime('2030-01-14', 12))
  const bad = (await rows('select at from attempts')).filter((a) => istHour(a.at.getTime()) < 8 || istHour(a.at.getTime()) >= 20)
  assert.deepEqual(bad, [])
})
test('messages overdue at night, after downtime, wait for the morning', async () => {
  await setClock(istTime('2030-01-07', 19)); await pay(); await setClock(istTime('2030-01-07', 21))
  const r = recorder(); await e.tick(r.send); assert.equal(r.sent.length, 0)
  await e.advanceTo(istTime('2030-01-08', 8), r.send); assert.equal(r.sent.length, 3)
})
test('paused while waiting for the form: silent, then one reminder after resume, not a burst', async () => {
  const { studentId } = await pay(); await e.tick(); await e.setPaused(studentId!, true, 'test')
  await e.advanceTo(TENAM + 30 * HOUR); assert.equal((await messages("template = 'form_reminder' and status = 'delivered'")).length, 0)
  await e.setPaused(studentId!, false, 'test'); await e.tick()
  assert.equal((await messages("template = 'form_reminder' and status = 'delivered'")).length, 2) // one round: phone and email
})
test('after 6 reminders it stops and asks the CRO to call, once', async () => {
  await pay(); await e.advanceTo(TENAM + 8 * 24 * HOUR)
  assert.equal((await messages("template = 'form_reminder'")).length, 12)
  assert.equal((await messages("template = 'form_escalate'")).length, 1)
  assert.equal((await messages("status = 'pending'")).length, 0)
})
test('two days of downtime cause one reminder, not a burst', async () => {
  await pay(); await e.tick(); await setClock(TENAM + 48 * HOUR); await e.tick()
  assert.equal((await messages("template = 'form_reminder' and status = 'delivered'")).length, 2) // one round: phone and email
})
test('the form is saved once, cancels reminders, and sends the app to parent and student', async () => {
  await pay(); const t = await token(); const form = FORM
  assert.equal((await e.submitForm(t, { ...form, consent: false })).state, 'no_consent')
  await Promise.all([e.submitForm(t, form), e.submitForm(t, form)])
  const code = async () => (await rows('select login_code from students'))[0].login_code
  const first = await code(); await e.submitForm(t, { ...form, childName: 'Changed' }); assert.equal(await code(), first)
  const r = recorder(); await e.tick(r.send)
  assert.deepEqual(r.sent.map((m) => m.to).sort(), ['+919876543210', '+919876543211'])
  await e.advanceTo(TENAM + 5 * HOUR)
  assert.equal((await messages("template = 'form_reminder' and status <> 'cancelled'")).length, 0)
  assert.ok((await messages("template = 'install_reminder'")).length)
})
test('a form link expires and shows nothing about the student', async () => {
  await pay(); const t = await token(); await setClock(TENAM + 8 * 24 * HOUR)
  assert.deepEqual(await e.openForm(t), { state: 'expired' })
  assert.equal((await e.submitForm(t, FORM)).state, 'expired')
})
test('first login stops the install reminders and is recorded once', async () => {
  const { studentId } = await pay(); await finishForm(); await e.tick()
  const [s] = await rows('select login_code from students')
  assert.equal(await e.login('WRONG'), null)
  assert.equal(await e.login(s.login_code.toLowerCase()), studentId)
  const first = (await rows('select first_login_at from students'))[0].first_login_at
  await setClock(TENAM + 9 * HOUR); await e.login(s.login_code); await e.tick()
  assert.deepEqual((await rows('select first_login_at from students'))[0].first_login_at, first)
  assert.equal((await messages("template = 'install_reminder' and status <> 'cancelled'")).length, 0)
})
test('WhatsApp fails, so SMS is used', async () => {
  await pay({ parentPhone: '+919876500001' }); await e.tick()
  const [m] = await messages("role = 'parent' and channels[1] = 'whatsapp'")
  assert.equal(m.status, 'delivered')
  assert.deepEqual((await rows('select channel, status from attempts where message_id = $1 order by at, channel desc', [m.id])).map((a) => [a.channel, a.status]), [['whatsapp', 'failed'], ['sms', 'delivered']])
})
test('a busy provider is retried later, then works', async () => {
  await pay({ parentPhone: '+919876500003' }); await e.tick(); await e.advanceTo(TENAM + HOUR)
  const [m] = await messages("role = 'parent' and channels[1] = 'whatsapp'")
  assert.equal(m.status, 'delivered')
  assert.equal((await rows('select 1 from attempts where message_id = $1', [m.id])).length, 3)
})
test('a bad number and a bounced email are both shown as failed', async () => {
  await pay({ parentPhone: '+919876500002', parentEmail: 'bounce@example.com' }); await e.tick()
  assert.deepEqual((await messages("role = 'parent' and round = 0")).map((m) => m.status), ['failed', 'failed'])
})
test('crash before the send: the message is still sent, once', async () => {
  await pay()
  await pool.query("update messages set status = 'sending', tries = 1, locked_until = now() - interval '1 second'")
  const r = recorder(); await e.tick(r.send)
  assert.equal(r.sent.length, 3)
})
test('crash during the send: email repeats safely with the same key, WhatsApp is never sent twice', async () => {
  await pay()
  await pool.query("update messages set status = 'sending', tries = 1, locked_until = now() - interval '1 second'")
  await pool.query("insert into attempts (message_id, channel, status, at) select id, channels[1], 'started', now() from messages")
  const r = recorder(); await e.tick(r.send)
  assert.ok(r.sent.every((m) => m.channel === 'email'))
  assert.deepEqual((await messages("channels[1] = 'whatsapp' and round = 0")).map((m) => m.status), ['unknown'])
})
test('an unclear WhatsApp result is shown to staff, and a late report settles it', async () => {
  await pay({ parentPhone: '+919876500004' }); await e.tick()
  const [m] = await messages("status = 'unknown'")
  const [a] = await rows('select id from attempts where message_id = $1', [m.id])
  assert.equal(await e.receipt(a.id, 'delivered'), true)
  assert.equal(await e.receipt(a.id, 'failed'), false)
  assert.equal((await messages(`id = ${m.id}`))[0].status, 'delivered')
})
test('pause stops messages, resume continues', async () => {
  const { studentId } = await pay(); await e.setPaused(studentId!, true, 'test')
  const r = recorder(); await e.advanceTo(TENAM + 6 * HOUR, r.send); assert.equal(r.sent.length, 0)
  await e.setPaused(studentId!, false, 'test'); await e.tick(r.send); assert.equal(r.sent.length, 3)
})
test('clicking "send again" twice sends one copy', async () => {
  await pay(); await e.tick(); const [m] = await messages()
  await Promise.all([e.resend(m.id, 'click-1', 'test'), e.resend(m.id, 'click-1', 'test')])
  const r = recorder(); await e.tick(r.send); assert.equal(r.sent.length, 1)
})
test('a new interval moves reminders that are already planned', async () => {
  await pay(); await e.tick(); const [before] = await messages("template = 'form_reminder'")
  await e.saveSettings({ ...(await e.getSettings()), intervalHours: 2 }, 'test')
  const [after] = await messages(`id = ${before.id}`)
  assert.equal(before.due_at.getTime() - after.due_at.getTime(), 2 * HOUR)
})
const student = async () => {
  await pay(); await finishForm()
  const [s] = await rows('select id, login_code from students')
  await e.login(s.login_code)
  return s.id as string
}
test('the class from the parent form is not asked again', async () => {
  const id = await student()
  assert.equal((await e.studentApp(id))!.answers.class, 'Class 10')
  assert.equal((await ask(id))!.id, 'examIntent')
})
test('a hidden question or a made-up answer is refused, and going back removes answers that stop being true', async () => {
  const id = await student()
  assert.equal(await e.answer(id, 'exam', 'JEE'), false)
  assert.equal(await e.answer(id, 'examIntent', 'nonsense'), false)
  await e.answer(id, 'examIntent', 'Yes'); assert.equal(await e.answer(id, 'exam', 'JEE'), true)
  await e.answer(id, 'examIntent', 'No')
  assert.deepEqual((await e.studentApp(id))!.answers, { class: 'Class 10', examIntent: 'No' })
})
test('staff can change the questions at once, and a student who already started is not affected', async () => {
  const id = await student()
  await e.saveQuestions({ contentItems: [], questions: [{ id: 'new', text: 'New?', options: ['a', 'b'] }] }, 'test')
  assert.equal((await ask(id))!.id, 'examIntent')
  const { studentId } = await pay({ name: 'Later' })
  const r = recorder(); await e.tick(r.send)
  await e.submitForm(r.sent.find((m) => m.body.includes('/form/'))!.body.split('/form/')[1].trim(), { ...FORM, childName: 'Later' })
  await e.login((await rows('select login_code from students where id = $1', [studentId]))[0].login_code)
  assert.equal((await ask(studentId!))!.id, 'new')
})
test('a payment with a wrong signature is refused', async () => {
  assert.equal((await receivePayment('{}', 'nope')).status, 401)
  assert.equal((await rows('select 1 from events')).length, 0)
})
test('a real payment with a bad phone number is kept for staff, once', async () => {
  for (let i = 0; i < 2; i++) assert.deepEqual(await samplePayment('pay_bad', kid({ parentPhone: '123' })), { status: 200, result: 'needs_attention' })
  assert.deepEqual((await rows('select id, student_id from events')), [{ id: 'pay_bad', student_id: null }])
})
test('other Razorpay events start nothing', async () => {
  const raw = JSON.stringify({ event: 'payment.failed', payload: {} })
  assert.equal((await receivePayment(raw, signPayment(raw))).result, 'ignored')
  assert.equal((await rows('select 1 from students')).length, 0)
})
test('staff fix a wrong number, send again, and it arrives', async () => {
  const { studentId } = await pay({ parentPhone: '+919876500002' }); await e.tick()
  const [m] = await messages("status = 'failed'")
  assert.equal(await e.updateContact(studentId!, { parentPhone: '+919876543210', parentEmail: 'neha@example.com' }, 'test'), true)
  await e.resend(m.id, 'fix', 'test'); const r = recorder(); await e.tick(r.send)
  assert.deepEqual(r.sent.map((x) => x.to), ['+919876543210'])
  assert.equal((await messages("status = 'failed' and resolved_at is null")).length, 0)
})
test('a missing study log nudges the student, then the parent, then the CRO after 3 days', async () => {
  await onboard(); await e.advanceTo(istTime('2030-01-10', 19.9))
  const log = await messages("template like 'log_%' and status = 'delivered'")
  assert.deepEqual(log.filter((m) => m.log_day === '2030-01-07').map((m) => [m.role, Math.round(istHour(m.sent_at.getTime()))]), [['student', 18], ['parent', 19]])
  assert.equal(log.filter((m) => m.template === 'log_escalate').length, 1)
})
test('a study log cancels that day’s nudge but not the next day’s', async () => {
  const id = await onboard(); await e.tick(); await e.addStudyLog(id, 'Maths'); await e.advanceTo(istTime('2030-01-08', 19.9))
  const days = (await messages("template = 'log_student' and status = 'delivered'")).map((m) => m.log_day)
  assert.deepEqual(days, ['2030-01-08'])
})
test('the rate limit blocks the 4th try', async () => {
  const tries = []; for (let i = 0; i < 4; i++) tries.push(await e.allow('x', 3, 3600))
  assert.deepEqual(tries, [true, true, true, false])
})
