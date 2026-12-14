'use client'

import { useActionState } from 'react'
import type { Result } from '@/app/admin/actions'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type Contact = { parentPhone: string; parentEmail: string; studentPhone: string }

export function ContactForm({ contact, action }: { contact: Contact; action: (state: Result | null, form: FormData) => Promise<Result> }) {
  const [state, submit, busy] = useActionState(action, null)
  return (
    <form action={submit} className="flex flex-col gap-4">
      <Field><FieldLabel htmlFor="parentPhone">Parent mobile</FieldLabel><Input id="parentPhone" name="parentPhone" type="tel" required defaultValue={contact.parentPhone} className="h-11" /></Field>
      <Field><FieldLabel htmlFor="parentEmail">Parent email</FieldLabel><Input id="parentEmail" name="parentEmail" type="email" required defaultValue={contact.parentEmail} className="h-11" /></Field>
      <Field><FieldLabel htmlFor="studentPhone">Student mobile</FieldLabel><Input id="studentPhone" name="studentPhone" type="tel" placeholder="Not given" defaultValue={contact.studentPhone} className="h-11" /></Field>
      {state && (state.ok ? <p role="status" className="text-sm text-success">{state.message}</p> : <FieldError>{state.message}</FieldError>)}
      <Button type="submit" variant="outline" size="lg" disabled={busy}>Save contact details</Button>
    </form>
  )
}
