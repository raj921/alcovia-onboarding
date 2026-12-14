import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { rows } from './db.ts'
import { sign, verify } from './token.ts'

// Two cookies, so a reviewer can be staff and a student in one browser. The role comes from the signature, never from the page.
// Sessions use real time, not the demo clock, so a fast-forward does not log staff out.
const NAME = { admin: 'alcovia_staff', student: 'alcovia_student' } as const
const DAYS = { admin: 1, student: 90 } as const
type Role = keyof typeof NAME

export async function startSession(role: Role, id: string) {
  const seconds = DAYS[role] * 86_400
  const options = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: seconds } as const
  ;(await cookies()).set(NAME[role], sign(role, id, Date.now() + seconds * 1000), options)
}
export const endSession = async (role: Role) => void (await cookies()).delete(NAME[role])

const read = async (role: Role) => {
  const check = verify(role, (await cookies()).get(NAME[role])?.value, Date.now())
  return 'id' in check ? check.id : null
}
// The database is checked too, so a removed person loses access at once.
export const currentStaff = cache(async () => {
  const id = await read('admin')
  if (!id) return null
  const [staff] = await rows<{ name: string }>("select name from staff where id = $1 and role = 'admin'", [id])
  return staff ?? null
})
export const currentStudent = cache(async () => {
  const id = await read('student')
  if (!id) return null
  const [student] = await rows<{ id: string }>('select id from students where id = $1 and first_login_at is not null', [id])
  return student?.id ?? null
})

export async function requireStaff() {
  return (await currentStaff()) ?? redirect((await currentStudent()) ? '/app' : '/login')
}
export async function requireStudent(): Promise<string> {
  return (await currentStudent()) ?? redirect((await currentStaff()) ? '/admin' : '/login')
}
