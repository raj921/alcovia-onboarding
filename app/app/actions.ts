'use server'

import { addStudyLog, answer } from '@/lib/engine'
import { requireStudent } from '@/lib/session'

/** Save one answer through the engine (it prunes answers that no longer apply). */
export async function saveAnswer(questionId: string, value: string): Promise<boolean> {
  const id = await requireStudent()
  return answer(id, String(questionId), String(value))
}

/** Save today's study log note (1–280 chars, trimmed). */
export async function saveStudyLog(note: string): Promise<boolean> {
  const trimmed = String(note).trim().slice(0, 280)
  if (!trimmed) return false
  const id = await requireStudent()
  await addStudyLog(id, trimmed)
  return true
}
