import type { Metadata } from 'next'
import { AdminNav } from '@/components/app/admin-nav'
import { attention, pipeline } from '@/lib/admin'
import { clock } from '@/lib/engine'
import { requireStaff } from '@/lib/session'
import { formatIst } from '@/lib/time'

export const metadata: Metadata = { title: { default: 'Students', template: '%s · Alcovia admin' } }
export const maxDuration = 60

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireStaff()
  const [problems, now] = await Promise.all([pipeline().then(attention), clock()])
  return (
    <>
      <AdminNav problems={problems.length} now={formatIst(now)} />
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">{children}</main>
    </>
  )
}
