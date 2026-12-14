import type { Metadata } from 'next'
import { QuestionEditor } from '@/components/app/question-editor'
import { rows } from '@/lib/db'
import type { QuestionSet } from '@/lib/onboarding'
import { requireStaff } from '@/lib/session'

export const metadata: Metadata = { title: 'Questions' }

export default async function Page() {
  await requireStaff()
  const [{ version, data }] = await rows<{ version: number; data: QuestionSet }>('select version, data from question_sets order by version desc limit 1')
  return <QuestionEditor key={version} version={version} saved={data} />
}
