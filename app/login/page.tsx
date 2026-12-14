import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import LoginCard from '@/components/spectrumui/logincard'
import { currentStaff, currentStudent } from '@/lib/session'

export const metadata: Metadata = { title: 'Log in' }

/** A code in the link is only filled in, never used: chat apps open links by themselves to make previews. */
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams
  if (!code) {
    if (await currentStaff()) redirect('/admin')
    if (await currentStudent()) redirect('/app')
  }
  return <LoginCard code={typeof code === 'string' ? code.slice(0, 20) : ''} />
}
