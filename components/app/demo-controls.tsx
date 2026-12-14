'use client'

import { useTransition } from 'react'
import { fastForward, resetDemo } from '@/app/admin/actions'
import { Button } from '@/components/ui/button'
import { HoldButton, run } from './action-button'

const STEPS = [['next', 'To the next message'], [4, '4 hours'], [24, '1 day']] as const

export function DemoControls() {
  const [busy, start] = useTransition()
  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={busy}>
      {STEPS.map(([by, label]) => <Button key={label} size="lg" variant="outline" disabled={busy} onClick={() => start(() => run(() => fastForward(by)))}>{label}</Button>)}
      <div className="sm:ml-auto"><HoldButton action={resetDemo} label="Hold to start over" confirmedLabel="Starting over" /></div>
      <p role="status" className="sr-only">{busy ? 'Working' : ''}</p>
    </div>
  )
}
