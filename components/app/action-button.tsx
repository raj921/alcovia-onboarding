'use client'

import { useTransition } from 'react'
import type { Result } from '@/app/admin/actions'
import { HoldToConfirmButton } from '@/components/spectrumui/hold-to-confirm'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'

export function show(result: Result) {
  if (result.ok) toast.success(result.message)
  else toast.error(result.message)
}
export const run = async (work: () => Promise<Result>) =>
  show(await work().catch(() => ({ ok: false, message: 'That did not work. Check your connection and try again.' })))

type Props = Omit<React.ComponentProps<typeof Button>, 'onClick'> & {
  /** Gets a fresh ID per click, so a repeated request is recognised. */
  action: (request: string) => Promise<Result>
}
export function ActionButton({ action, disabled, ...props }: Props) {
  const [busy, start] = useTransition()
  return <Button type="button" {...props} disabled={busy || disabled} aria-busy={busy} onClick={() => start(() => run(() => action(crypto.randomUUID())))} />
}

export function HoldButton({ action, ...props }: { action: () => Promise<Result>; label: string; confirmedLabel: string; icon?: React.ReactNode }) {
  const [busy, start] = useTransition()
  return <HoldToConfirmButton {...props} disabled={busy} onConfirm={() => start(() => run(action))} />
}
