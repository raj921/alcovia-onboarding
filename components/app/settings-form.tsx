'use client'

import { useState, useTransition } from 'react'
import { saveSettings } from '@/app/admin/actions'
import { QuantityStepper } from '@/components/spectrumui/quantity-stepper'
import { TreeNav } from '@/components/spectrumui/tree-nav'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FIELDS, TEMPLATES, type Field as Key, type Settings, type TemplateKey } from '@/lib/defaults'
import { run } from './action-button'
import { PageHead } from './page-head'

const RULES: { id: string; title: string; about: string; keys: Key[] }[] = [
  { id: 'timing', title: 'Sending hours', about: 'A message due outside these hours waits for the next morning. It is never skipped.', keys: ['openHour', 'closeHour'] },
  { id: 'reminders', title: 'Reminders', about: 'These apply to the form and to the first login. After the last reminder we stop, and the CRO is asked to call.', keys: ['intervalHours', 'maxReminders', 'stuckHours'] },
  { id: 'logs', title: 'Study log', about: 'If there is no log by this hour, the student gets a nudge, and the parent one hour later.', keys: ['logHour', 'quietDays'] },
]
const GROUPS = ['Messages to families', 'Study log messages', 'Messages to the CRO']
const groupOf = (key: string) => (key.startsWith('cro_') || key.endsWith('escalate') ? 2 : key.startsWith('log_') ? 1 : 0)
const WORDS = ['student', 'parent', 'parentPhone', 'link', 'code', 'cro', 'round', 'days']
const PLACE = 'grid scroll-mt-32 gap-6 border-t py-8 md:grid-cols-[14rem_1fr]'

export function SettingsForm({ saved }: { saved: Settings }) {
  const [s, setS] = useState(saved)
  const [busy, start] = useTransition()
  const changed = JSON.stringify(s) !== JSON.stringify(saved)
  const template = (key: TemplateKey, part: 'subject' | 'body', value: string) => setS({ ...s, templates: { ...s.templates, [key]: { ...s.templates[key], [part]: value } } })
  return (
    <form onSubmit={(e) => { e.preventDefault(); start(() => run(() => saveSettings(s))) }}>
      <PageHead title="Settings" action={<Button type="submit" size="lg" disabled={busy || !changed} aria-busy={busy}>Save settings</Button>}>Changes apply at once, also to reminders that are already planned.</PageHead>
      <div className="grid gap-8 pt-8 lg:grid-cols-[12rem_1fr]">
        <nav aria-label="On this page" className="hidden lg:block"><TreeNav className="sticky top-24" items={[...RULES.map((r) => ({ label: r.title, href: `#${r.id}` })), ...GROUPS.map((label, i) => ({ label, href: `#group-${i}` }))]} /></nav>
        <div className="min-w-0">
          {RULES.map((rule) => (
            <section key={rule.id} id={rule.id} className={PLACE}>
              <div className="flex flex-col gap-1"><h2 className="text-base font-semibold">{rule.title}</h2><p className="text-sm text-muted-foreground">{rule.about}</p></div>
              <div className="flex flex-col gap-4">
                {rule.keys.map((key) => {
                  const { label, min, max } = FIELDS[key]
                  return (
                    <div key={key} role="group" aria-label={label} className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm">{label}</span>
                      <QuantityStepper value={s[key]} min={min} max={max} onValueChange={(value) => setS((old) => ({ ...old, [key]: value }))} />
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
          {GROUPS.map((title, i) => (
            <section key={title} id={`group-${i}`} className={PLACE}>
              <div className="flex flex-col gap-1">
                <h2 className="text-base font-semibold">{title}</h2>
                <p className="text-sm text-muted-foreground">Words you can use: <span className="font-mono text-xs break-words">{WORDS.map((w) => `{{${w}}}`).join(' ')}</span></p>
              </div>
              <div className="flex flex-col gap-8">
                {(Object.keys(TEMPLATES) as TemplateKey[]).filter((k) => groupOf(k) === i).map((key) => (
                  <fieldset key={key} className="flex min-w-0 flex-col gap-3">
                    <legend className="mb-3 text-sm font-medium">{TEMPLATES[key].label}</legend>
                    <Field><FieldLabel htmlFor={`${key}-subject`} className="font-normal text-muted-foreground">Email subject</FieldLabel><Input id={`${key}-subject`} required value={s.templates[key].subject} onChange={(e) => template(key, 'subject', e.target.value)} /></Field>
                    <Field><FieldLabel htmlFor={`${key}-body`} className="font-normal text-muted-foreground">Message</FieldLabel><Textarea id={`${key}-body`} required rows={3} value={s.templates[key].body} onChange={(e) => template(key, 'body', e.target.value)} /></Field>
                  </fieldset>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </form>
  )
}
