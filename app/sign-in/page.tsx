import { redirect } from "next/navigation"

/** One login only: /login (code for students, email + password for staff). */
export default function Page() {
  redirect("/login")
}
