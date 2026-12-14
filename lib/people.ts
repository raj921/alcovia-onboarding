import type { Person } from './engine.ts'

/** Indian mobile numbers in any common format become +91XXXXXXXXXX. Anything else is null. */
export function phone(input: unknown) {
  const digits = String(input ?? '').replace(/\D/g, '').replace(/^(?:0|91)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null
}
export const email = (input: unknown) => {
  const value = String(input ?? '').trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 200 ? value : null
}

export function person(input: Record<string, unknown>): Person | { error: string } {
  const name = String(input.name ?? '').trim().slice(0, 100)
  const parentName = String(input.parentName ?? '').trim().slice(0, 100)
  const [parentPhone, parentEmail] = [phone(input.parentPhone), email(input.parentEmail)]
  if (!name || !parentName) return { error: 'Enter the student and parent names.' }
  if (!parentPhone) return { error: 'Enter a valid 10-digit Indian mobile number for the parent.' }
  if (!parentEmail) return { error: 'Enter a valid email for the parent.' }
  const studentPhone = input.studentPhone ? phone(input.studentPhone) : undefined
  if (studentPhone === null) return { error: 'The student mobile number is not valid. Fix it or leave it empty.' }
  return { name, parentName, parentPhone, parentEmail, studentPhone }
}
