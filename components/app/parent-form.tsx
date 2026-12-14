'use client'

import { useActionState } from 'react'
import { Check } from 'lucide-react'

import { submitParentForm } from '@/app/form/[token]/actions'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const classes = ['Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12']

export function ParentForm({
  token,
  studentName,
  studentPhone,
}: {
  token: string
  studentName: string
  studentPhone: string
}) {
  const [state, submit, busy] = useActionState(submitParentForm.bind(null, token), null)

  if (state?.ok) {
    return (
      <div role="status" className="flex flex-col items-start gap-4">
        <span className="rounded-full bg-primary p-3 text-primary-foreground">
          <Check className="size-6" aria-hidden="true" />
        </span>
        <h2 className="font-heading text-xl font-semibold">Done — thank you!</h2>
        <p className="text-muted-foreground">
          We&apos;ll message the app link and login code to you and your child right away.
          Your child can open the app and log in with that code.
        </p>
      </div>
    )
  }

  return (
    <form action={submit} className="flex flex-col gap-5">
      <Field>
        <FieldLabel htmlFor="childName">Child&apos;s full name</FieldLabel>
        <Input
          id="childName"
          name="childName"
          required
          maxLength={80}
          defaultValue={studentName}
          className="h-11"
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="grade">Class</FieldLabel>
        <Select name="grade" required items={classes} placeholder="Choose a class">
          <SelectTrigger id="grade" className="w-full text-base data-[size=default]:h-11 md:text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {classes.map((name) => (
              <SelectItem key={name} value={name}>{name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field>
        <FieldLabel htmlFor="studentPhone">Child&apos;s mobile (optional)</FieldLabel>
        <div className="relative">
          <span className="absolute inset-y-0 left-3 flex items-center text-muted-foreground md:text-sm">+91</span>
          <Input
            id="studentPhone"
            name="studentPhone"
            type="tel"
            inputMode="numeric"
            pattern="[6-9][0-9]{9}"
            maxLength={10}
            defaultValue={studentPhone}
            title="Enter a 10-digit mobile number"
            aria-describedby="phone-help"
            className="h-11 pl-12"
          />
        </div>
        <FieldDescription id="phone-help">We&apos;ll send the app link here too.</FieldDescription>
      </Field>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0 accent-primary" />
        I&apos;m the parent or guardian, and I agree to Alcovia using these details to run the program.
      </label>

      {state && !state.ok && <FieldError id="parent-form-error">{state.message}</FieldError>}

      <Button type="submit" className="h-11" disabled={busy} aria-busy={busy}>
        Finish and get the app link
      </Button>
    </form>
  )
}
