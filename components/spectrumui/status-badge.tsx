// Adapted from the Spectrum UI status badge (https://ui.spectrumhq.in, Apache-2.0). Changed: our colour tokens and statuses.
import { CircleCheck, CircleDashed, CircleX, Clock5, TriangleAlert } from 'lucide-react'
import type { Tone } from '@/lib/labels'

const TONES = {
  good: { icon: CircleCheck, className: 'bg-success/10 text-success ring-success/25' },
  bad: { icon: CircleX, className: 'bg-destructive/10 text-destructive ring-destructive/25' },
  warn: { icon: TriangleAlert, className: 'bg-warning/10 text-warning ring-warning/25' },
  wait: { icon: Clock5, className: 'bg-muted text-foreground ring-foreground/15' },
  off: { icon: CircleDashed, className: 'bg-muted text-muted-foreground ring-foreground/10' },
}

export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const { icon: Icon, className } = TONES[tone]
  return (
    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-xs leading-none font-medium whitespace-nowrap ring-1 ring-inset ${className}`}>
      <Icon className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden />
      {children}
    </span>
  )
}
