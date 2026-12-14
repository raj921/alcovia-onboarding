'use client'

import { useRef, useState, useTransition } from 'react'
import { addStudent } from '@/app/admin/actions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'

const TEXT = {
  trial: { open: 'Grant a free trial', title: 'Grant a free trial', about: 'The parent gets the form link by phone and email. After this, a trial works the same as a payment.', save: 'Start trial' },
  payment: { open: 'Make a test payment', title: 'Make a test payment', about: 'This sends the same signed notice Razorpay sends. No money moves.', save: 'Pay (test)' },
}

export function PersonDialog({ kind }: { kind: 'trial' | 'payment' }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, start] = useTransition()
  // One ID for each time the dialog opens: pressing the button twice is still one request.
  const request = useRef('')
  const t = TEXT[kind]
  const field = (name: string, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <Field><FieldLabel htmlFor={`${kind}-${name}`}>{label}</FieldLabel><Input id={`${kind}-${name}`} name={name} required maxLength={100} className="h-11" {...props} /></Field>
  )
  return (
    <Dialog open={open} onOpenChange={(next: boolean) => { setOpen(next); setError(''); if (next) request.current = crypto.randomUUID() }}>
      <DialogTrigger render={<Button size="lg" />}>{t.open}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader><DialogTitle>{t.title}</DialogTitle><DialogDescription>{t.about}</DialogDescription></DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          start(async () => {
            const result = await addStudent(kind, request.current, form).catch(() => ({ ok: false, message: 'That did not work. Try again.' }))
            if (!result.ok) return setError(result.message)
            setOpen(false)
            toast.success(result.message)
          })
        }}>
          {field('name', 'Student name')}
          {field('parentName', 'Parent name')}
          {field('parentPhone', 'Parent mobile', { type: 'tel', inputMode: 'tel', placeholder: '98765 43210' })}
          {field('parentEmail', 'Parent email', { type: 'email' })}
          {field('studentPhone', 'Student mobile (optional)', { type: 'tel', inputMode: 'tel', required: false })}
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter><Button type="submit" size="lg" disabled={busy} aria-busy={busy}>{t.save}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
