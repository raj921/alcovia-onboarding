import 'server-only'
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

function secret() {
  const value = process.env.APP_SECRET
  if (!value || value.length < 32) throw new Error('APP_SECRET must be set to at least 32 characters')
  return value
}
export const hmac = (text: string, key = secret()) => createHmac('sha256', key).update(text).digest('hex')
export function same(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}

export type Purpose = 'onboarding' | 'student' | 'admin'

/** The purpose is signed too, so a form link can never be used as a login. */
export const sign = (purpose: Purpose, id: string, expires: number) => `${id}.${expires.toString(36)}.${hmac(`${purpose}|${id}|${expires}`)}`

export function verify(purpose: Purpose, token: string | undefined, now: number): { id: string } | { error: 'invalid' | 'expired' } {
  const [id, exp, signature, extra] = (token ?? '').split('.')
  const expires = parseInt(exp ?? '', 36)
  if (!id || !signature || extra !== undefined || !Number.isSafeInteger(expires)) return { error: 'invalid' }
  if (!same(signature, hmac(`${purpose}|${id}|${expires}`))) return { error: 'invalid' }
  return now < expires ? { id } : { error: 'expired' }
}

/** Sign a small JSON payload (used for demo payment links). Tamper-proof, expiring. */
export function signData(data: unknown, expires: number): string {
  const payload = Buffer.from(JSON.stringify({ data, exp: expires })).toString('base64url')
  return `${payload}.${hmac(payload)}`
}

export function verifyData<T>(token: string | undefined, now = Date.now()): { data: T } | { error: 'invalid' | 'expired' } {
  const [payload, signature, extra] = (token ?? '').split('.')
  if (!payload || !signature || extra !== undefined || !same(signature, hmac(payload))) return { error: 'invalid' }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { data: T; exp?: unknown }
    if (!Number.isSafeInteger(parsed.exp)) return { error: 'invalid' }
    return now < (parsed.exp as number) ? { data: parsed.data } : { error: 'expired' }
  } catch {
    return { error: 'invalid' }
  }
}

const derive = (password: string, salt: string) =>
  new Promise<string>((ok, fail) => scrypt(password, salt, 32, (error, key) => (error ? fail(error) : ok(key.toString('hex')))))
export async function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${await derive(password, salt)}`
}
/** Does the same work when there is no such account, so the time taken gives nothing away. */
export async function checkPassword(password: string, hash: string | null | undefined) {
  const [salt, key] = (hash ?? 'none:none').split(':')
  return same(await derive(password, salt), key)
}
