import { contentItems, questions, type QuestionSet } from './onboarding.ts'

export const TEMPLATES = {
  form_link: { label: 'Parent: form link', subject: 'Welcome to Alcovia: one short form', body: 'Hi {{parent}}, welcome to Alcovia! Please fill in this short form so {{student}} can start: {{link}}' },
  form_reminder: { label: 'Parent: form reminder', subject: 'Reminder: {{student}} is waiting to start', body: 'Hi {{parent}}, {{student}} can start as soon as you fill in this 2-minute form: {{link}}' },
  install_link: { label: 'Parent and student: app link', subject: 'Get the Alcovia app', body: 'Open the Alcovia app: {{link}} {{student}} logs in with the code {{code}}.' },
  install_reminder: { label: 'Parent and student: app reminder', subject: 'Reminder: {{student}} has not logged in yet', body: '{{student}} is one step away. Open the app: {{link}} and log in with the code {{code}}.' },
  cro_new: { label: 'CRO: new student', subject: 'New student: {{student}}', body: '{{student}} ({{parent}}) entered onboarding. The form link is on its way to the parent.' },
  cro_form_reminder: { label: 'CRO: form still open', subject: '{{student}}: form still open', body: '{{parent}} has not filled in the form for {{student}}. We sent reminder {{round}}. No action needed yet.' },
  cro_install_reminder: { label: 'CRO: no login yet', subject: '{{student}}: no login yet', body: '{{student}} has not logged in to the app. We sent reminder {{round}}. No action needed yet.' },
  form_escalate: { label: 'CRO: please call about the form', subject: 'Please call {{parent}} about {{student}}', body: '{{parent}} did not answer {{round}} form reminders, so we stopped. Please call {{parentPhone}}. {{link}}' },
  install_escalate: { label: 'CRO: please call about the app', subject: 'Please call {{parent}}: {{student}} has not logged in', body: 'The form is done, but {{student}} has not logged in after {{round}} reminders, so we stopped. Please call {{parentPhone}}. {{link}}' },
  log_student: { label: 'Student: study log missing', subject: 'Add your study log', body: 'Hi {{student}}, you have not added your study log today. It takes one minute: {{link}}' },
  log_parent: { label: 'Parent: study log missing', subject: '{{student}} has no study log today', body: 'Hi {{parent}}, {{student}} has not added a study log today. A quick reminder from you may help.' },
  log_escalate: { label: 'CRO: student went quiet', subject: '{{student}} went quiet', body: '{{student}} has not added a study log for {{days}} days. We reminded the student and parent each day. Please call {{parentPhone}}. {{link}}' },
}
export type TemplateKey = keyof typeof TEMPLATES
export type Template = { subject: string; body: string }

export type Settings = {
  intervalHours: number
  maxReminders: number
  openHour: number
  closeHour: number
  stuckHours: number
  logHour: number
  quietDays: number
  templates: Record<TemplateKey, Template>
}

export const SETTINGS: Settings = {
  intervalHours: 4, maxReminders: 6, openHour: 8, closeHour: 20, stuckHours: 48, logHour: 18, quietDays: 3,
  templates: Object.fromEntries(Object.entries(TEMPLATES).map(([k, { subject, body }]) => [k, { subject, body }])) as Settings['templates'],
}

/** One list drives the settings page, its limits and the server check. */
export const FIELDS = {
  intervalHours: { label: 'Hours between reminders', min: 1, max: 72 },
  maxReminders: { label: 'Reminders before we ask the CRO to call', min: 0, max: 30 },
  openHour: { label: 'Start sending at (hour, IST)', min: 0, max: 23 },
  closeHour: { label: 'Stop sending at (hour, IST)', min: 1, max: 24 },
  stuckHours: { label: 'Hours in one stage before a student counts as stuck', min: 1, max: 720 },
  logHour: { label: 'Daily study log check (hour, IST)', min: 0, max: 23 },
  quietDays: { label: 'Days without a log before we ask the CRO to call', min: 1, max: 30 },
} as const
export type Field = keyof typeof FIELDS

export function settingsProblems(s: Settings): string[] {
  const out: string[] = []
  for (const [key, { label, min, max }] of Object.entries(FIELDS)) {
    const value = s[key as Field]
    if (!Number.isInteger(value) || value < min || value > max) out.push(`${label}: enter a whole number from ${min} to ${max}.`)
  }
  if (s.openHour >= s.closeHour) out.push('Messages must start before they stop.')
  else if (s.logHour < s.openHour || s.logHour >= s.closeHour) out.push('The study log check must be inside sending hours.')
  for (const key of Object.keys(TEMPLATES) as TemplateKey[]) {
    const t = s.templates[key]
    if (!t?.subject?.trim() || !t?.body?.trim()) out.push(`"${TEMPLATES[key].label}" needs a subject and a message.`)
    else if (TEMPLATES[key].body.includes('{{link}}') && !key.startsWith('cro_') && !key.endsWith('escalate') && !t.body.includes('{{link}}')) out.push(`"${TEMPLATES[key].label}" must contain {{link}}.`)
  }
  return out
}

/** Used for students who have not logged in yet. Staff edit it on the settings page. */
export const QUESTIONS: QuestionSet = { questions, contentItems }

/** Public on purpose: the hosted demo holds only made-up people. Set ADMIN_PASSWORD for anything real. */
export const DEMO_PASSWORD = 'alcovia-demo'
export const STAFF = [
  { name: 'Demo Admin', email: 'admin@example.com', phone: '+919800000100', role: 'admin' },
  { name: 'Asha Rao', email: 'asha.cro@example.com', phone: '+919800000101', role: 'cro' },
  { name: 'Kabir Sethi', email: 'kabir.cro@example.com', phone: '+919800000102', role: 'cro' },
] as const
