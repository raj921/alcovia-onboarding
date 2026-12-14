import { Check, GraduationCap, MapPin, Smartphone, Users } from "lucide-react"
import Image from "next/image"

import { ParentForm } from "@/components/app/parent-form"
import { openForm } from "@/lib/engine"

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const form = await openForm(token)
  const phone10 =
    form.state === "open" && form.studentPhone
      ? form.studentPhone.replace(/\D/g, "").slice(-10)
      : ""

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted p-4 sm:p-6 lg:p-10">
      <div className="grid w-full max-w-6xl overflow-hidden rounded-3xl border bg-card shadow-sm lg:grid-cols-2">
        {/* Photo panel — banner on mobile, right column on desktop (Untitled UI contact-form pattern) */}
        <section className="relative order-first h-60 overflow-hidden lg:order-2 lg:h-auto" aria-label="Parent and child studying together">
          <Image
            src="https://images.unsplash.com/photo-1758687126375-e2c1683219e9?q=80&w=1600&auto=format&fit=crop"
            alt="A parent helping their child study at a desk with a laptop and notebook"
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-black/10 to-transparent" />

          <div className="absolute top-24 right-5 hidden rounded-xl border border-white/30 bg-white/15 px-3 py-2 text-xs text-white backdrop-blur-md sm:block lg:top-1/3">
            <p className="font-semibold">Alcovia families</p>
            <p className="mt-0.5 flex items-center gap-1 text-white/85">
              <MapPin className="size-3.5" /> Learning together at home
            </p>
          </div>

          <div className="absolute inset-x-0 bottom-0 p-6 text-white">
            <p className="font-serif text-2xl italic sm:text-3xl">
              Learning together,
              <br />
              one step at a time.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <span className="flex items-center gap-2 rounded-lg border border-white/30 bg-white/15 px-3 py-2 backdrop-blur-md">
                <Users className="size-4 shrink-0" /> For parents &amp; students, Class 7–12
              </span>
              <span className="hidden items-center gap-2 rounded-lg border border-white/30 bg-white/15 px-3 py-2 backdrop-blur-md sm:flex">
                <Smartphone className="size-4 shrink-0" /> App link on your phone
              </span>
            </div>
          </div>
        </section>

        {/* Form side */}
        <section className="flex flex-col gap-8 p-6 sm:p-10">
          <p className="flex items-center gap-2">
            <span className="rounded-md bg-primary p-1.5 text-primary-foreground">
              <GraduationCap className="size-4" />
            </span>
            <span className="font-heading text-base font-semibold">Alcovia</span>
          </p>

          {form.state === "open" ? (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="font-heading text-2xl font-semibold">Set up your child&apos;s account</h1>
                <p className="text-muted-foreground">Takes about 1 minute.</p>
              </div>

              <ParentForm token={token} studentName={form.student} studentPhone={phone10} />

              <p className="text-center text-xs text-muted-foreground">
                We&apos;ll message the app link to you right after this.
              </p>
            </>
          ) : form.state === "done" ? (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="font-heading text-2xl font-semibold">Already filled in</h1>
                <p className="text-muted-foreground">Thanks — we have what we need.</p>
              </div>
              <div role="status" className="flex flex-col items-start gap-4">
                <span className="rounded-full bg-primary p-3 text-primary-foreground">
                  <Check className="size-6" aria-hidden="true" />
                </span>
                <p className="text-muted-foreground">
                  This form was already submitted. The app link and login code are on
                  their way by message — your child can log in with that code.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="font-heading text-2xl font-semibold">This link doesn&apos;t work</h1>
                <p className="text-muted-foreground">
                  It may have expired, or it may already have been used.
                </p>
              </div>
              <p className="text-muted-foreground">
                Please ask Alcovia to send you a new link, and we&apos;ll get your
                child set up right away.
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  )
}
