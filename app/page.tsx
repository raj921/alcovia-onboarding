import { redirect } from 'next/navigation'
import { currentStaff, currentStudent } from '@/lib/session'

export default async function Page() {
  if (await currentStaff()) redirect('/admin')
  if (await currentStudent()) redirect('/app')
  redirect('/login')
}
