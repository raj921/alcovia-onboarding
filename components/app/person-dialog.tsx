'use client'

import { useRef, useState, useTransition } from 'react'
import { addStudent, type Result } from '@/app/admin/actions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast'

const TEXT = {
  trial: { open: 'Grant a free trial', title: 'Grant a free trial', about: 'The parent gets the form link by phone and email. After this, a trial works the same as a payment.', save: 'Start trial' },
  payment: { open: 'Create payment link', title: 'Create a payment link', about: 'The parent pays on the link, then gets the onboarding form link automatically. Without Razorpay keys this is a demo checkout page.', save: 'Create link' },
}

export function PersonDialog({ kind }: { kind: 'trial' | 'payment' }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [link, setLink] = useState<string | null>(null)
  const [busy, start] = useTransition()
  // One ID for each time the dialog opens: pressing the button twice is still one request.
  const request = useRef('')
  const t = TEXT[kind]
  const field = (name: string, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <Field><FieldLabel htmlFor={`${kind}-${name}`}>{label}</FieldLabel><Input id={`${kind}-${name}`} name={name} required maxLength={100} className="h-11" {...props} /></Field>
  )
  return (
    <Dialog open={open} onOpenChange={(next: boolean) => { setOpen(next); setError(''); setLink(null); if (next) request.current = crypto.randomUUID() }}>
      <DialogTrigger render={<Button size="lg" />}>{t.open}</DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader><DialogTitle>{t.title}</DialogTitle><DialogDescription>{t.about}</DialogDescription></DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(event) => {
          event.preventDefault()
          if (link) return
          const form = new FormData(event.currentTarget)
          start(async () => {
            const result: Result = await addStudent(kind, request.current, form).catch((): Result => ({ ok: false, message: 'That did not work. Try again.' }))
            if (!result.ok) return setError(result.message)
            if (result.link) return setLink(result.link)
            setOpen(false)
            toast.success(result.message)
          })
        }}>
          {field('name', 'Student name')}
          {field('parentName', 'Parent name')}
          {field('parentPhone', 'Parent mobile', { type: 'tel', inputMode: 'tel', placeholder: '98765 43210' })}
          {field('parentEmail', 'Parent email', { type: 'email' })}
          {field('studentPhone', 'Student mobile (optional)', { type: 'tel', inputMode: 'tel', required: false })}
          {kind === 'payment' && field('amount', 'Amount (₹)', { type: 'number', inputMode: 'numeric', min: 1, max: 1000000, placeholder: '4999' })}
          {link && (
            <Field>
              <FieldLabel htmlFor="payment-link">Payment link</FieldLabel>
              <Input id="payment-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
              <p className="text-sm text-muted-foreground">
                Send this to the parent. After payment, the onboarding form link goes out automatically.{' '}
                <a className="underline" href={link} target="_blank" rel="noreferrer">Open link</a>
              </p>
            </Field>
          )}
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            {link
              ? <Button type="button" size="lg" onClick={() => setOpen(false)}>Done</Button>
              : <Button type="submit" size="lg" disabled={busy} aria-busy={busy}>{t.save}</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
