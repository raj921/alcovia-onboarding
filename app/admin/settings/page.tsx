import type { Metadata } from 'next'
import { SettingsForm } from '@/components/app/settings-form'
import { getSettings } from '@/lib/engine'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: 'Settings' }

export default async function Page() {
  await requireStaff()
  return <SettingsForm saved={await getSettings()} />
}
