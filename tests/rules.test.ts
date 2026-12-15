import assert from 'node:assert/strict'
import { test } from 'node:test'
import fc from 'fast-check'
import { QUESTIONS, SETTINGS, settingsProblems } from '../lib/defaults.ts'
import { conditionsOf, contentFor, nextQuestion, problems, type Answers, type QuestionSet } from '../lib/onboarding.ts'
import { HOUR, isOpen, istTime, nextOpen } from '../lib/time.ts'
import { email, phone } from '../lib/people.ts'

process.env.APP_SECRET = 'test-secret-that-is-long-enough-123456'
const { checkPassword, hashPassword, sign, signData, verify, verifyData } = await import('../lib/token.ts')
const hours = { openHour: 8, closeHour: 20 }

test('a reminder due at 10 PM goes out at 8 AM the next day', () => {
  assert.equal(nextOpen(istTime('2026-12-15', 22), hours), istTime('2026-12-16', 8))
  assert.equal(nextOpen(istTime('2026-12-15', 3), hours), istTime('2026-12-15', 8))
})
test('8 AM is open and 8 PM is closed', () => {
  assert.equal(isOpen(istTime('2026-12-15', 8), hours), true)
  assert.equal(isOpen(istTime('2026-12-15', 20) - 1, hours), true)
  assert.equal(isOpen(istTime('2026-12-15', 20), hours), false)
})
test('INVARIANT quiet hours: any time becomes an open time, never earlier, never more than a day later', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 4e12 }), fc.integer({ min: 0, max: 23 }), fc.integer({ min: 1, max: 24 }), (t, a, b) => {
    fc.pre(a < b)
    const h = { openHour: a, closeHour: b }
    const at = nextOpen(t, h)
    return isOpen(at, h) && at >= t && at - t < 24 * HOUR && nextOpen(at, h) === at
  }))
})

const walk = (set: QuestionSet, picks: number[]) => {
  const answers: Answers = {}
  const asked: string[] = []
  for (let i = 0; ; i++) {
    const q = nextQuestion(answers, set)
    if (!q) return { answers, asked }
    asked.push(q.id)
    answers[q.id] = q.options[(picks[i % picks.length] ?? 0) % q.options.length]
  }
}
test('"No" to the exam question: no exam question and no exam content, whatever else is answered', () => {
  fc.assert(fc.property(fc.array(fc.nat(9), { minLength: 1, maxLength: 12 }), (picks) => {
    const { answers, asked } = walk(QUESTIONS, picks)
    if (answers.examIntent === 'Yes') return
    assert.ok(!asked.includes('exam'))
    assert.ok(contentFor(answers, QUESTIONS).every((c) => !['jee', 'neet', 'cuet', 'other-exam'].includes(c.id)))
  }))
})
test('INVARIANT no contradictions: for any valid question set, every asked question matches the answers, and it always ends', () => {
  const sets = fc.array(fc.record({ options: fc.integer({ min: 2, max: 4 }), from: fc.nat(20), is: fc.nat(3), rule: fc.boolean() }), { minLength: 1, maxLength: 12 })
    .map((specs): QuestionSet => ({
      contentItems: [],
      questions: specs.map((s, i) => {
        const source = i ? s.from % i : 0
        return { id: `q${i}`, text: `Q${i}`, options: Array.from({ length: s.options }, (_, n) => `a${n}`), ...(i && s.rule && { showIf: { questionId: `q${source}`, in: [`a${s.is % specs[source].options}`] } }) }
      }),
    }))
  fc.assert(fc.property(sets, fc.array(fc.nat(9), { minLength: 1, maxLength: 12 }), (set, picks) => {
    assert.deepEqual(problems(set), [])
    const { answers, asked } = walk(set, picks)
    assert.equal(new Set(asked).size, asked.length)
    for (const id of asked) {
      for (const rule of conditionsOf(set.questions.find((q) => q.id === id)!.showIf)) assert.ok(rule.in.includes(answers[rule.questionId]))
    }
  }))
})
test('broken question sets are caught in plain words', () => {
  assert.deepEqual(problems(QUESTIONS), [])
  assert.match(problems({ contentItems: [], questions: [{ id: 'a', text: 'A', options: ['x', 'y'], showIf: { questionId: 'later', in: ['x'] } }] })[0], /question above/)
})

test('links: expire, cannot be edited, and cannot be used for another purpose', () => {
  const token = sign('onboarding', 'student-1', 1000)
  assert.deepEqual(verify('onboarding', token, 999), { id: 'student-1' })
  assert.deepEqual(verify('onboarding', token, 1000), { error: 'expired' })
  assert.deepEqual(verify('admin', token, 999), { error: 'invalid' })
  assert.deepEqual(verify('onboarding', token.replace('student-1', 'student-2'), 999), { error: 'invalid' })
  fc.assert(fc.property(fc.string(), (junk) => 'error' in verify('onboarding', junk, 0)))
})
test('phones and emails are cleaned or refused', () => {
  for (const p of ['9876543210', '+91 98765 43210', '09876543210', '919876543210']) assert.equal(phone(p), '+919876543210')
  for (const p of ['12345', '1234567890', '', null]) assert.equal(phone(p), null)
  assert.equal(email(' A@B.com '), 'a@b.com')
  assert.equal(email('nope'), null)
})
test('settings that would break sending are refused', () => {
  assert.deepEqual(settingsProblems(SETTINGS), [])
  assert.ok(settingsProblems({ ...SETTINGS, openHour: 20, closeHour: 8 }).length)
  assert.ok(settingsProblems({ ...SETTINGS, intervalHours: 0 }).length)
  assert.ok(settingsProblems({ ...SETTINGS, templates: { ...SETTINGS.templates, form_link: { subject: 'x', body: 'no link' } } }).length)
})
test('signed data (demo payment links): round-trips, tampering and expiry are refused', () => {
  const token = signData({ person: { name: 'Asha' }, amount: 4999 }, Date.now() + 60_000)
  assert.deepEqual(verifyData(token), { data: { person: { name: 'Asha' }, amount: 4999 } })
  const [payload, signature] = token.split('.')
  assert.equal('error' in verifyData(`${payload}x.${signature}`), true)
  assert.equal('error' in verifyData(token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a')), true)
  assert.deepEqual(verifyData(signData({ x: 1 }, Date.now() - 1)), { error: 'expired' })
  assert.deepEqual(verifyData(undefined), { error: 'invalid' })
})
test('staff passwords: only the right one works, and an account without a password never does', async () => {
  const hash = await hashPassword('correct')
  assert.equal(await checkPassword('correct', hash), true)
  for (const [word, stored] of [['wrong', hash], ['', hash], ['none', null], ['', null]] as const) assert.equal(await checkPassword(word, stored), false)
})
