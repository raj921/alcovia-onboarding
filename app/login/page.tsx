import type { Metadata } from 'next'
import LoginCard from '@/components/spectrumui/logincard'

export const metadata: Metadata = {
  title: 'Log in',
  description: 'Log in to Alcovia: students use the code from their message, staff use their email.',
  robots: { index: true, follow: true },
}

/** A code in the link is only filled in, never used: chat apps open links by themselves to make previews.
 *  Always shows the box, so someone logged in as staff can still log in as a student in the same browser. */
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams
  return <LoginCard code={typeof code === 'string' ? code.slice(0, 20) : ''} />
}
