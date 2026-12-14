import { GraduationCap, MapPin, Smartphone, Users } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const classes = ["Class 7", "Class 8", "Class 9", "Class 10", "Class 11", "Class 12"]

async function submitForm(formData: FormData) {
  "use server"
  
  console.log("parent form received", [...formData.keys()])
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted p-4 sm:p-6 lg:p-10">
      <div className="grid w-full max-w-6xl overflow-hidden rounded-3xl border bg-card shadow-sm lg:grid-cols-2">
        
        <section className="relative order-first h-60 overflow-hidden lg:order-2 lg:h-auto" aria-label="Parent and child studying together">
        
          <img
            src="https://images.unsplash.com/photo-1758687126375-e2c1683219e9?q=80&w=1600&auto=format&fit=crop"
            alt="A parent helping their child study at a desk with a laptop and notebook"
            className="absolute inset-0 h-full w-full object-cover"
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

          <div className="flex flex-col gap-2">
            <h1 className="font-heading text-2xl font-semibold">Set up your child&apos;s account</h1>
            <p className="text-muted-foreground">Takes about 1 minute.</p>
          </div>

          <form action={submitForm} className="flex flex-col gap-5">
            <input type="hidden" name="token" value={token} />

            <Field>
              <FieldLabel htmlFor="childName">Child&apos;s full name</FieldLabel>
              <Input id="childName" name="childName" required maxLength={80} className="h-11" />
            </Field>

            <Field>
              <FieldLabel htmlFor="grade">Class</FieldLabel>
              <Select name="grade" required items={classes} placeholder="Choose a class">
                <SelectTrigger id="grade" className="w-full text-base data-[size=default]:h-11 md:text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="studentPhone">Child&apos;s mobile (optional)</FieldLabel>
              <div className="relative">
                <span className="absolute inset-y-0 left-3 flex items-center text-muted-foreground md:text-sm">+91</span>
                <Input
                  id="studentPhone"
                  name="studentPhone"
                  type="tel"
                  inputMode="numeric"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  title="Enter a 10-digit mobile number"
                  aria-describedby="phone-help"
                  className="h-11 pl-12"
                />
              </div>
              <FieldDescription id="phone-help">We&apos;ll send the app link here too.</FieldDescription>
            </Field>

            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0 accent-primary" />
              I&apos;m the parent or guardian, and I agree to Alcovia using these details to run the program.
            </label>

            <Button type="submit" className="h-11">Finish and get the app link</Button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            We&apos;ll message the app link to you right after this.
          </p>
        </section>
      </div>
    </main>
  )
}
