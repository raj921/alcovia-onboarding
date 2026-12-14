'use server'

import { submitForm } from '@/lib/engine'

const CLASSES = ['Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12']

export type ParentState = { ok: true } | { ok: false; message: string } | null

/** Validate everything again on the server, then save through the engine. */
export async function submitParentForm(
  token: string,
  _prev: ParentState,
  formData: FormData,
): Promise<ParentState> {
  const childName = String(formData.get('childName') ?? '').trim()
  const grade = String(formData.get('grade') ?? '')
  const studentPhone = String(formData.get('studentPhone') ?? '').trim()
  const consent = formData.get('consent') === 'on'

  if (childName.length < 2 || childName.length > 80)
    return { ok: false, message: "Enter your child's full name." }
  if (!CLASSES.includes(grade))
    return { ok: false, message: 'Choose a class.' }
  if (studentPhone && !/^[6-9][0-9]{9}$/.test(studentPhone))
    return { ok: false, message: 'Enter a 10-digit mobile number, or leave it blank.' }
  if (!consent)
    return { ok: false, message: 'Please tick the box to agree.' }

  const result = await submitForm(token, {
    childName,
    grade,
    studentPhone: studentPhone || undefined,
    consent,
  })
  if (result.state === 'done') return { ok: true }
  if (result.state === 'no_consent')
    return { ok: false, message: 'Please tick the box to agree.' }
  return {
    ok: false,
    message: 'This link has expired or has already been used. Please ask Alcovia to send a new one.',
  }
}
