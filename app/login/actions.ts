'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { rows } from '@/lib/db'
import { allow, login } from '@/lib/engine'
import { endSession, startSession } from '@/lib/session'
import { checkPassword } from '@/lib/token'

const WRONG = 'That did not match. Check it and try again.'

/** One box for everyone: an email is staff, a code is a student. The server decides the role. */
export async function logIn(_: string | null, form: FormData): Promise<string | null> {
  const who = String(form.get('who') ?? '').trim().slice(0, 200)
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
  if (!(await allow(`login:${ip}`, 20, 900))) return 'Too many tries. Wait 15 minutes, then try again.'

  if (who.includes('@')) {
    const [staff] = await rows("select id, password_hash from staff where email = $1 and role = 'admin'", [who.toLowerCase()])
    if (!(await checkPassword(String(form.get('password') ?? '').slice(0, 200), staff?.password_hash))) return WRONG
    await startSession('admin', String(staff.id))
    redirect('/admin')
  }
  const student = await login(who)
  if (!student) return WRONG
  await startSession('student', student)
  redirect('/app')
}

export async function logOut() {
  await endSession('admin')
  redirect('/login')
}
export async function logOutStudent() {
  await endSession('student')
  redirect('/login')
}
