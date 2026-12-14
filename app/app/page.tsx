import { redirect } from "next/navigation"

import { StudentFlow } from "@/components/app/student-flow"
import { studentApp } from "@/lib/engine"
import { requireStudent } from "@/lib/session"

export default async function Page() {
  const id = await requireStudent()
  const data = await studentApp(id)
  if (!data) redirect("/login")
  return (
    <StudentFlow
      name={data.name}
      done={data.done}
      initialAnswers={data.answers}
      initialLog={data.log}
      set={data.set}
    />
  )
}
