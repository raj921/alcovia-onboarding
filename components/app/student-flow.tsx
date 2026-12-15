"use client"

import { useState, useTransition } from "react"
import { ArrowLeft, Check, LogOut } from "lucide-react"

import { saveAnswer, saveStudyLog } from "@/app/app/actions"
import { logOutStudent } from "@/app/login/actions"
import { Brand } from "@/components/app/brand"
import { ThemeToggle } from "@/components/app/theme-toggle"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Field } from "@/components/ui/field"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"
import {
  answerQuestion,
  contentFor,
  nextQuestion,
  progressFor,
  pruneAnswers,
  visibleQuestions,
  type Answers,
  type ContentItem,
  type QuestionSet,
} from "@/lib/onboarding"

function PicksList({ items }: { items: ContentItem[] }) {
  return (
    <Card className="py-0">
      <ul className="divide-y divide-border">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 px-4 py-3">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />
            <span className="text-base">{item.title}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

const SAVE_FAILED = "That did not save. Check your internet and try again."
const Problem = ({ text }: { text: string }) => (text ? <p role="alert" className="text-sm text-destructive">{text}</p> : null)

export function StudentFlow({
  name: studentName,
  done,
  initialAnswers,
  initialLog,
  set,
}: {
  name: string
  done: boolean
  initialAnswers: Answers
  initialLog: string | null
  set: QuestionSet
}) {
  const [answers, setAnswers] = useState<Answers>(() =>
    pruneAnswers(initialAnswers, set),
  )
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [saving, startSaving] = useTransition()
  const [home, setHome] = useState(done)
  const [logNote, setLogNote] = useState(initialLog ?? "")
  const [savedLog, setSavedLog] = useState(initialLog)
  const [editingLog, setEditingLog] = useState(initialLog === null)
  const [savingLog, startSavingLog] = useTransition()

  function onSaveLog() {
    const note = logNote.trim()
    if (!note) return
    startSavingLog(async () => {
      if (!(await saveStudyLog(note).catch(() => false))) return setError(SAVE_FAILED)
      setError("")
      setSavedLog(note)
      setEditingLog(false)
    })
  }

  const pruned = pruneAnswers(answers, set)
  const visible = visibleQuestions(pruned, set)
  const current =
    visible.find((question) => question.id === currentId) ??
    nextQuestion(pruned, set)
  const currentIndex = current
    ? visible.findIndex((question) => question.id === current.id)
    : -1
  const prevQuestion = currentIndex > 0 ? visible[currentIndex - 1] : undefined
  const selected = current ? pruned[current.id] : undefined
  const displayName = studentName.trim() || null

  function persist(nextAnswers: Answers, nextCurrentId: string | null) {
    const kept = pruneAnswers(nextAnswers, set)
    setAnswers(kept)
    setCurrentId(nextCurrentId)
  }

  function onSelect(value: string | null) {
    if (!value || !current) return
    setError("")
    persist(answerQuestion(pruned, current.id, value, set), current.id)
  }

  // Moves on only after the server has saved the answer, so the screen never shows what was not stored.
  function onContinue() {
    if (!current || selected === undefined) return
    startSaving(async () => {
      if (!(await saveAnswer(current.id, selected).catch(() => false))) return setError(SAVE_FAILED)
      setError("")
      const next = nextQuestion(pruned, set)
      persist(pruned, next ? next.id : null)
      if (!next) setHome(false)
    })
  }

  function onBack() {
    if (prevQuestion) persist(pruned, prevQuestion.id)
  }

  if (home) {
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col gap-6 px-4 pb-6">
        <header className="flex h-16 items-center justify-between">
          <Brand />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <form action={logOutStudent}><Button type="submit" variant="ghost" size="icon" aria-label="Log out"><LogOut /></Button></form>
          </div>
        </header>
        <h1 className="font-heading text-2xl font-semibold">
          Hi {displayName ?? "there"}
        </h1>
        <section className="flex flex-col gap-3" aria-label="For you">
          <h2 className="text-base font-semibold">For you</h2>
          <PicksList items={contentFor(pruned, set)} />
        </section>
        <section className="flex flex-col gap-3" aria-label="Today's study log">
          <h2 className="text-base font-semibold">Today&apos;s study log</h2>
          <Card className="py-0">
            <div className="flex flex-col gap-3 px-4 py-4">
              {!editingLog && savedLog ? (
                <>
                  <p className="flex items-start gap-3 text-base">
                    <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                    <span className="flex-1">{savedLog}</span>
                  </p>
                  <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setEditingLog(true)}>
                    Edit log
                  </Button>
                </>
              ) : (
                <>
                  <label htmlFor="study-log" className="text-sm text-muted-foreground">
                    What did you study today?
                  </label>
                  <Textarea
                    id="study-log"
                    rows={3}
                    maxLength={280}
                    value={logNote}
                    onChange={(e) => setLogNote(e.target.value)}
                    placeholder="e.g. Maths — fractions, 30 minutes"
                    className="text-base"
                  />
                  <Button
                    type="button"
                    className="h-11 w-full"
                    disabled={!logNote.trim() || savingLog}
                    aria-busy={savingLog}
                    onClick={onSaveLog}
                  >
                    Save log
                  </Button>
                  <Problem text={error} />
                </>
              )}
            </div>
          </Card>
        </section>
      </main>
    )
  }

  if (!current) {
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col gap-6 px-4 py-6">
        <h1 className="font-heading text-2xl font-semibold">
          You&apos;re all set{displayName ? `, ${displayName}` : ""}
        </h1>
        <section className="flex flex-col gap-3" aria-label="Picked for you">
          <h2 className="text-base font-semibold">Picked for you</h2>
          <PicksList items={contentFor(pruned, set)} />
        </section>
        <Button className="h-12 w-full text-base" onClick={() => setHome(true)}>
          Go to my home
        </Button>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col gap-4 px-4 py-4">
      <header className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 [&_svg]:size-5"
          aria-label="Back"
          disabled={!prevQuestion}
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>
        <Progress
          value={progressFor(pruned, set)}
          aria-label="Onboarding progress"
          className="flex-1"
        />
      </header>

      <div key={current.id} aria-live="polite" className="flex flex-1 flex-col justify-center gap-6">
        <h1
          id="onboarding-question"
          className="font-heading text-2xl leading-snug font-semibold"
        >
          {current.text}
        </h1>

        <Field>
          <RadioGroup
            aria-labelledby="onboarding-question"
            value={selected ?? ""}
            onValueChange={onSelect}
            className="gap-2"
          >
            {current.options.map((option) => {
              const isSelected = selected === option
              return (
                <label
                  key={option}
                  className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-2 transition-colors duration-150 focus-within:ring-3 focus-within:ring-ring/30 motion-reduce:transition-none ${
                    isSelected
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:border-control"
                  }`}
                >
                  <RadioGroupItem value={option} className="size-5 shrink-0" />
                  <span className="flex-1 text-base">{option}</span>
                  {isSelected && (
                    <Check aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  )}
                </label>
              )
            })}
          </RadioGroup>
        </Field>
      </div>

      <div className="flex flex-col gap-2 pb-2">
        <Problem text={error} />
        <Button
          type="button"
          className="h-12 w-full text-base"
          disabled={selected === undefined || saving}
          aria-busy={saving}
          onClick={onContinue}
        >
          Continue
        </Button>
      </div>
    </main>
  )
}
