# Loom script (10–15 min, two parts)

Record at https://alcovia-production-4118c585.up.railway.app — staff demo
login: `admin@example.com` / `alcovia-demo`. Reset first: Admin → Demo →
“Hold to start over”, so every timestamp below is fresh.

## Part 1 — Demo (~6 min)

1. **Trigger (0:00–1:00).** Admin → Students → grant a free trial (or a test
   payment from Demo): parent mobile ending in `43210`, student name
   “Test Student”. Open Demo → Outbox: form link sent to parent on
   WhatsApp + email, and the CRO notified. Same path for payment and trial.
2. **Reminders + quiet hours (1:00–3:00).** Demo → “To the next message” a
   few times: reminders every 4 hours to parent + CRO. Keep advancing until
   a reminder falls due at night — point at the outbox timestamps: it is
   *not* sent at night, it goes out at 8:00 AM IST. Advance once more to
   land it. Mention: interval, quiet hours and the 6-reminder cap are all
   editable in Settings.
3. **Parent form (3:00–4:00).** Open the form link from the message.
   Name is prefilled from the payment; pick Class 10, submit. Point out:
   submitting instantly queues the app-link + login code to parent and
   student (check the outbox), and cancels the form reminders.
4. **Student (4:00–5:30).** Log in at `/login` with the code from the
   message (phone width). Class is already answered — she is *not* asked
   again. Answer Yes → JEE → No → Confidence. Back up and flip the exam
   answer to show the JEE answer/content disappear; flip back. Finish:
   “Picked for you” = JEE starter plan + confidence, no contradictions.
   On home, add today's study log.
5. **Admin view (5:30–6:00).** Students pipeline: Test Student is Active,
   waited-time stuck counters reset. Open the student: full timeline —
   every message, channel, status, attempt. Show Demo outbox failed/
   bounced examples as the “needs attention” queue.

## Part 2 — Reasoning (~5 min)

- **Architecture:** one Next.js server + Postgres; stage is a *view* over
  real event times, never stored — it cannot drift. The tick claims due
  messages with 2-minute locks (`SKIP LOCKED`), sends in small batches,
  and is safe to run from many workers or overlap itself.
- **No duplicates, nothing lost:** unique keys on events and messages;
  save-before-send; a crash mid-send leaves the row locked, then either
  retries (email: same idempotency key, safe to repeat) or marks WhatsApp/
  SMS `unknown` for staff — never an automatic resend. Retries fall back
  WhatsApp → SMS → email, then “needs attention”.
- **Time:** all scheduling in IST by construction (explicit Asia/Kolkata
  math), quiet hours move due times forward to 8 AM, never skip.
- **Decision model:** questions and content are versioned JSON in the
  database, edited in Admin → Questions without a deploy; students stay
  pinned to the set they started on. Rules: show the first unanswered
  question whose condition matches; changing an answer prunes whatever no
  longer applies — so “No” to exams can never surface exam prep. **No LLM
  in v1**: eligibility must be deterministic and auditable. Later, an LLM
  could summarise free-text study logs for the CRO — advice beside the
  rules, never gating content or sending.
- **Stage 6:** daily study-log nudges are built (student → parent →
  CRO after 3 quiet days, same quiet hours/config). Class/mentor sessions
  are the designed next table (`sessions`, same messages machinery) —
  explained here, deliberately not built in v1.
- **Metrics:** form completion + time-to-form, first-login conversion,
  reminders per student, escalations per 100, failure rate by channel,
  day-1/7 retention and log streaks. If reminders rise but completion
  doesn't, the fix is channel/message, not more volume.
- **What breaks at 10,000 students:** the single ticker becomes many
  stateless workers (claims already allow it); then DB pooling and
  provider rate limits, then partitioning messages by due time. The
  engine's invariants don't change, only the runner count.
- **V1 cuts:** real provider credentials/template approvals, native APK
  (mobile web `/app` instead), per-parent quiet hours, sessions table.
