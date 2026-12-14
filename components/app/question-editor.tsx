'use client'

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { saveQuestions } from '@/app/admin/actions'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { conditionsOf, problems, type ContentItem, type Question, type QuestionSet, type RuleCondition } from '@/lib/onboarding'
import { run } from './action-button'
import { PageHead } from './page-head'

const ALWAYS = 'always'
const newId = () => `q_${crypto.randomUUID().slice(0, 8)}`

/** "Show only if <question> was answered <any of these>". Only questions above can be chosen, so rules cannot loop. */
function Rules({ id, rules, above, onChange }: { id: string; rules: RuleCondition[]; above: Question[]; onChange: (rules: RuleCondition[]) => void }) {
  const set = (index: number, rule: RuleCondition | null) => onChange(rule ? rules.with(index, rule) : rules.toSpliced(index, 1))
  const items = [{ value: ALWAYS, label: 'Everyone' }, ...above.map((q) => ({ value: q.id, label: q.text }))]
  const shown = rules.length ? rules : [null]
  if (!above.length) return <p className="text-sm text-muted-foreground">Everyone sees this first.</p>
  return (
    <div className="flex flex-col gap-3">
      {shown.map((rule, i) => {
        const source = above.find((q) => q.id === rule?.questionId)
        return (
          <div key={i} className="flex flex-col gap-2">
            <Field>
              <FieldLabel htmlFor={`${id}-rule-${i}`} className="font-normal text-muted-foreground">{i ? 'and answered' : 'Shown to'}</FieldLabel>
              <Select items={items} value={rule?.questionId ?? ALWAYS} onValueChange={(value: string | null) => value === ALWAYS || !value ? rule && set(i, null) : rule ? set(i, { questionId: value, in: [] }) : onChange([{ questionId: value, in: [] }])}>
                <SelectTrigger id={`${id}-rule-${i}`} className="h-auto min-h-9 w-full text-left whitespace-normal"><SelectValue /></SelectTrigger>
                <SelectContent>{items.map((item) => <SelectItem key={item.value} value={item.value}>{item.value === ALWAYS ? item.label : `Students who answered: ${item.label}`}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            {rule && !source && <p className="text-sm text-destructive">This rule points to a question that is not above. Choose another.</p>}
            {rule && source && (
              <div role="group" aria-label={`Answers to ${source.text}`} className="flex flex-wrap gap-2">
                {source.options.map((option) => {
                  const on = rule.in.includes(option)
                  return (
                    <button key={option} type="button" aria-pressed={on} onClick={() => set(i, { ...rule, in: on ? rule.in.filter((v) => v !== option) : [...rule.in, option] })}
                      className="min-h-9 rounded-full border border-control px-3 text-sm transition-colors duration-150 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/30 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                      {option}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
      {rules.length > 0 && <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => onChange([...rules, { questionId: above[0].id, in: [] }])}><Plus /> Add another condition</Button>}
    </div>
  )
}

export function QuestionEditor({ saved, version }: { saved: QuestionSet; version: number }) {
  const [set, setSet] = useState(saved)
  const [busy, start] = useTransition()
  const { questions, contentItems } = set
  const issues = problems(set)
  const changed = JSON.stringify(set) !== JSON.stringify(saved)
  const question = (i: number, part: Partial<Question>) => setSet({ ...set, questions: questions.with(i, { ...questions[i], ...part }) })
  const item = (i: number, part: Partial<ContentItem>) => setSet({ ...set, contentItems: contentItems.with(i, { ...contentItems[i], ...part }) })
  const move = (i: number, by: number) => setSet({ ...set, questions: questions.with(i, questions[i + by]).with(i + by, questions[i]) })
  const rule = (rules: RuleCondition[]) => ({ showIf: rules.length ? rules : undefined })

  return (
    <form className="flex flex-col gap-8" onSubmit={(e) => { e.preventDefault(); start(() => run(() => saveQuestions(set))) }}>
      <PageHead title="Questions" action={<Button type="submit" size="lg" disabled={busy || !changed || issues.length > 0} aria-busy={busy}>Save questions</Button>}>
        Version {version}. A student keeps the version they started with, so a change never breaks answers already given.
      </PageHead>
      {issues.length > 0 && <ul role="alert" className="flex flex-col gap-1 rounded-2xl border border-destructive/40 p-4 text-sm text-destructive">{issues.map((p, i) => <li key={i}>{p}</li>)}</ul>}

      <section className="flex flex-col gap-4" aria-labelledby="ask">
        <h2 id="ask" className="text-base font-semibold">What we ask</h2>
        <ol className="flex flex-col gap-4">
          {questions.map((q, i) => (
            <li key={q.id} className="grid gap-6 rounded-2xl border p-6 md:grid-cols-2">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">Question {i + 1}</h3>
                  <div className="flex">
                    <Button type="button" variant="ghost" size="icon" aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Move question ${i + 1} down`} disabled={i === questions.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Delete question ${i + 1}`} onClick={() => setSet({ ...set, questions: questions.toSpliced(i, 1) })}><Trash2 /></Button>
                  </div>
                </div>
                <Field><FieldLabel htmlFor={`${q.id}-text`} className="font-normal text-muted-foreground">Question</FieldLabel><Input id={`${q.id}-text`} value={q.text} onChange={(e) => question(i, { text: e.target.value })} /></Field>
                <Rules id={q.id} rules={conditionsOf(q.showIf)} above={questions.slice(0, i)} onChange={(rules) => question(i, rule(rules))} />
              </div>
              <Field><FieldLabel htmlFor={`${q.id}-options`} className="font-normal text-muted-foreground">Answers, one on each line</FieldLabel>
                <Textarea id={`${q.id}-options`} rows={Math.max(4, q.options.length + 1)} value={q.options.join('\n')} onChange={(e) => question(i, { options: e.target.value.split('\n') })} onBlur={() => question(i, { options: q.options.map((o) => o.trim()).filter(Boolean) })} /></Field>
            </li>
          ))}
        </ol>
        <Button type="button" variant="outline" size="lg" className="w-fit" onClick={() => setSet({ ...set, questions: [...questions, { id: newId(), text: '', options: ['Yes', 'No'] }] })}><Plus /> Add a question</Button>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="show">
        <h2 id="show" className="text-base font-semibold">What we show after the questions</h2>
        <ul className="divide-y rounded-2xl border">
          {contentItems.map((c, i) => (
            <li key={c.id} className="grid gap-6 p-6 md:grid-cols-2">
              <div className="flex items-end gap-2">
                <Field><FieldLabel htmlFor={`${c.id}-title`} className="font-normal text-muted-foreground">Title</FieldLabel><Input id={`${c.id}-title`} value={c.title} onChange={(e) => item(i, { title: e.target.value })} /></Field>
                <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${c.title || 'this item'}`} onClick={() => setSet({ ...set, contentItems: contentItems.toSpliced(i, 1) })}><Trash2 /></Button>
              </div>
              <Rules id={c.id} rules={conditionsOf(c.showIf)} above={questions} onChange={(rules) => item(i, rule(rules))} />
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" size="lg" className="w-fit" onClick={() => setSet({ ...set, contentItems: [...contentItems, { id: newId(), title: '' }] })}><Plus /> Add content</Button>
      </section>
    </form>
  )
}
