# Loom script — Alcovia take-home (12 min)

Site: https://alcovia-production-4118c585.up.railway.app
Staff demo login: `admin@example.com` / `alcovia-demo`
Before recording: Admin → Demo → **Hold to start over** (fresh demo data).

Format below: **SHOW** = what to click/show · **SAY** = words to read out.

---

## Part 1 — Demo (~6 min)

### 0:00 — Intro
- **SHOW:** Students pipeline page.
- **SAY:** “This is Alcovia’s zero-touch onboarding engine. A student goes from payment or trial to onboarded — and stays engaged — with nobody chasing anything by hand. I’ll run one student end to end, then explain the design.”

### 0:30 — Stage 1: trigger
- **SHOW:** Click **Grant a free trial**. Fill: Student name `Loom Demo Student`, Parent name `Loom Demo Parent`, Parent mobile `9876543210`, Parent email `loomdemo@example.com`, Student mobile `9876543211`. Click **Start trial**.
- **SAY:** “A trial and a payment enter through the exact same code path — a Razorpay webhook or this button. The event is saved with a unique ID first, so the same webhook arriving twenty times, or a double-click here, still creates exactly one onboarding.”

### 1:15 — Stage 2: link + CRO
- **SHOW:** Pipeline row (Waiting for form). Open **Demo → Outbox**, point at the top rows: CRO “new student” email, parent form link on WhatsApp and email — all Delivered.
- **SAY:** “Instantly, the parent gets a unique signed form link by WhatsApp and email, and the assigned CRO is notified. The link expires in 7 days and exposes nothing about any other student.”

### 1:45 — Stage 3: reminders + quiet hours
- **SHOW:** Demo → **To the next message**, click a few times. Stop when the outbox shows “form reminder — Delivered” to parent (WhatsApp + email) and “form still open” to the CRO. Keep clicking until a reminder shows **8:00 AM** the next day.
- **SAY:** “No form? Reminders go to parent and CRO every four hours — I just fast-forwarded the demo clock. This one was due at night, so instead of sending at 10 PM it went out at 8 AM. Quiet hours are 8 to 8 IST, configurable in Settings, along with the interval and the cap: after six reminders we stop messaging and escalate to a CRO call — exactly once.”

### 3:30 — Stage 4: form → app link
- **SHOW:** Open the form link from the student’s message (Admin → student → timeline, or the outbox message). Name/mobile are prefilled. Choose **Class 10**, tick consent, **Finish and get the app link**.
- **SAY:** “The parent submits once — name, class, optional student mobile, consent. That single transaction saves the form, generates the login code, and queues the app link to parent *and* student. If she hadn’t logged in, install reminders would follow the same four-hour, quiet-hours rules.”

### 4:15 — Install link lands
- **SHOW:** Demo → **To the next message** once or twice. Outbox: “app link” Delivered to parent WhatsApp and student WhatsApp. Open the student link (`/login?code=…`).
- **SAY:** “First login is how we detect install — an app can’t report itself, so the code login is the proof, and it stops the install reminders immediately.”

### 4:45 — Stage 5: adaptive questions (mobile width)
- **SHOW:** Log in. First screen is the exam question — Class 10 was pre-answered from the form, so it isn’t asked again. Pick **Yes → JEE**, Continue.
- **SAY:** “Questions are rules over plain data, editable in Admin → Questions with no deploy. Watch this bit — I’ll go back and change my answer.”
- **SHOW:** Back, Back → **No** → Continue. It lands on “sold something” — the exam question is skipped. Back → **Yes** → Continue: JEE is asked *again* (the old answer was pruned). Pick JEE, Continue → sold: **No** → help: **Study habits** → Continue.
- **SAY:** “Changing an answer deletes every answer it makes untrue. A student who says no to exams can never be shown exam prep — that’s guaranteed by the pruning logic, not by careful prompting. There is deliberately no LLM in this path: eligibility must be deterministic and auditable.”

### 6:00 — Finish + home + study log
- **SHOW:** “You’re all set, Loom Demo Student” — picks: JEE starter plan + study routine. **Go to my home** → “Hi Loom Demo Student”, same list. In Today’s study log type `Maths - algebra practice, 30 minutes`, **Save log**.
- **SAY:** “Same list on home, plus the daily study log. If she misses tomorrow’s log, the engine nudges her, then her parent, then escalates to the CRO after three quiet days — same quiet hours, same settings.”

### 6:45 — Admin wrap-up
- **SHOW:** Admin pipeline: Loom Demo Student = **Active**. Open her page: timeline of every message with channel/status/attempts. Scroll the pipeline “Needs attention” list (bounced email, invalid number, unusable payment from the seed data).
- **SAY:** “Staff see the true stage — it’s computed from event times, never stored — how long anyone is stuck, and everything that failed. Pause, resume, resend, fix a wrong number: all here, no engineer needed.”

---

## Part 2 — Reasoning (~5 min, stay on this pipeline/timeline screen or the architecture)

### 7:30 — Architecture + reliability (30% of the grade, slow down here)
- **SAY:** “One Next.js server, Postgres, and a one-minute tick. Stage is a view over real event times, so the admin panel cannot drift from reality. Sending is claim-based: a worker locks due rows for two minutes, commits, then sends in small batches. Unique keys on events and messages make webhooks, retries, restarts and double-clicks harmless. If the server dies mid-send, locks expire; email repeats safely with the same idempotency key, WhatsApp and SMS are marked *unknown* for staff instead of risking a duplicate. Three tries with backoff per channel, then fallback WhatsApp → SMS → email, then it lands in Needs attention — nothing fails silently.”
- **SAY:** “All scheduling is computed in Asia/Kolkata explicitly, so server timezone is irrelevant. A missed tick loses nothing — overdue work goes out once, in the morning, never as a burst.”

### 9:00 — Decision model & AI stance
- **SAY:** “Questions and content are versioned JSON in the database; students stay pinned to the set they started on, so editing questions mid-flight can’t corrupt a journey. The model is: show the first unanswered question whose rule matches; prune on change. I would *not* put an LLM here — it cannot guarantee ‘never contradict an answer’. Where it earns its place later is summarising free-text study logs for the CRO — advice next to the rules, never gating content or sending.”

### 10:00 — Stage 6, cuts, metrics
- **SAY:** “Stage 6 today: daily study-log nudges are built and tested. Class and mentor sessions are designed as a new table feeding the same messages machinery — deliberately not built in v1. Other cuts: mock providers with a real outbox, mobile web instead of an APK, global quiet hours instead of per-parent. The metrics I’d watch: form completion and time-to-form, first-login conversion, reminders per student, escalations per hundred, failure rate by channel, and day-7 retention with log streaks. If reminders rise but completion doesn’t, the intervention is message or channel — not more volume.”

### 11:00 — 10,000 students
- **SAY:** “What breaks first is not the invariants — it’s the runner: one ticker becomes many stateless workers, which the claim locks already allow; then connection pooling and provider rate limits; then partitioning messages by due time. And a live-change example: WhatsApp-first with email fallback is already the default; per-parent quiet hours would be a settings override on the student row — the scheduling math is already per-message.”

### 11:45 — Close
- **SAY:** “Everything you saw is the hosted build, backed by 49 engine tests — including the same webhook twenty times at once, eight workers racing, and a week-long invariant that nothing is ever sent at night. Happy to go deeper in the interview.”
- **SHOW:** GitHub repo tab + hosted URL in the browser address bar. Stop recording.
