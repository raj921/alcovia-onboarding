'use server'

import { addStudyLog, answer } from '@/lib/engine'
import { requireStudent } from '@/lib/session'

/** Save one answer through the engine (it prunes answers that no longer apply). */
export async function saveAnswer(questionId: string, value: string) {
  const id = await requireStudent()
  await answer(id, questionId, value)
}

/** Save today's study log note (1–280 chars, trimmed). */
export async function saveStudyLog(note: string) {
  const trimmed = note.trim().slice(0, 280)
  if (!trimmed) return
  const id = await requireStudent()
  await addStudyLog(id, trimmed)
}
