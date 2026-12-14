// Adapted from the Spectrum UI login card (https://ui.spectrumhq.in, Apache-2.0).
// Changed: one box for a login code or an email, real sign-in, our colour tokens, shorter motion.
'use client'

import { motion, useReducedMotion } from 'motion/react'
import { useActionState, useState } from 'react'
import { logIn } from '@/app/login/actions'
import { Brand } from '@/components/app/brand'
import { ThemeToggle } from '@/components/app/theme-toggle'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

export default function LoginCard({ code }: { code: string }) {
  const [who, setWho] = useState(code)
  const [error, submit, busy] = useActionState(logIn, null)
  const still = useReducedMotion()
  const staff = who.includes('@')
  return (
    <main className="flex min-h-svh flex-col bg-muted">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6"><Brand /><ThemeToggle /></div>
      <div className="flex flex-1 items-center justify-center p-4 pb-16">
        <motion.div initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15, ease: 'easeOut' }}
          className="flex w-full max-w-md flex-col gap-8 rounded-3xl border bg-card p-6 sm:p-8">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-2xl font-semibold">Log in to Alcovia</h1>
            <p className="text-sm text-muted-foreground">{code ? 'Your code is filled in. Press Log in to start.' : 'Students use the code from the message. Staff use their email.'}</p>
          </div>
          <form action={submit} className="flex flex-col gap-6">
            <Field>
              <FieldLabel htmlFor="who">Login code or email</FieldLabel>
              <Input id="who" name="who" required maxLength={200} value={who} onChange={(e) => setWho(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} aria-invalid={Boolean(error)} aria-describedby={error ? 'login-error' : undefined} className="h-12" />
            </Field>
            {staff && (
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input id="password" name="password" type="password" required maxLength={200} autoComplete="current-password" className="h-12" />
                <FieldDescription>Only for Alcovia staff.</FieldDescription>
              </Field>
            )}
            {error && <FieldError id="login-error">{error}</FieldError>}
            <Button type="submit" className="h-12 w-full text-base" disabled={busy} aria-busy={busy}>Log in</Button>
          </form>
        </motion.div>
      </div>
    </main>
  )
}
