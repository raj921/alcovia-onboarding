# Alcovia onboarding

Student onboarding engine: a payment or free trial enrols a student, the
parent fills a short form, the student logs in with a code, answers a few
rule-based questions, and gets a personalised home. Staff (admin/CRO) watch
the pipeline, fix contact details, edit questions and settings, and get
escalated to call parents who stop replying. Reminders go out on WhatsApp,
then SMS, then email — mock providers locally, never at night (IST).

## Stack

- Next.js 16 (App Router, server actions) + React 19 + TypeScript
- Postgres via `pg` (no ORM); UI from shadcn/ui (`@ui-sdk`, Spectrum-style
  components in `components/spectrumui`) + Tailwind v4 tokens
- Node's built-in test runner (no test framework)

## Run locally

Needs a Postgres database. Create `.env.local`:

```
DATABASE_URL=postgres://user:pass@localhost:5432/alcovia
APP_SECRET=<long random string>          # signs login sessions, form links, codes
CRON_SECRET=<long random string>         # bearer token for POST /api/cron/tick
RAZORPAY_WEBHOOK_SECRET=<from Razorpay>  # optional until webhooks are live
RAZORPAY_KEY_ID=<from Razorpay>          # set with the secret for real payment links
RAZORPAY_KEY_SECRET=<from Razorpay>      # unset = demo payment links (mock checkout)
DELIVERY_WEBHOOK_SECRET=<random string>  # optional until webhooks are live
APP_URL=http://localhost:3000            # base URL used in message links
ADMIN_PASSWORD=<optional>                # defaults to the demo password below
```

```bash
npm install
npm run db:setup   # schema + settings/questions/staff, seeds demo students if empty
npm run dev        # http://localhost:3000 (redirects to /login)
```

Demo staff login (when `ADMIN_PASSWORD` is unset): `admin@example.com` /
`alcovia-demo`. Set `DEMO_MODE=off` to disable the demo page and its
clock/reset controls in real use.

## Routes

| Route | Who | What |
| --- | --- | --- |
| `/login` | everyone | One box: students enter the code from their message; staff enter email + password. Role is decided by the server. `/sign-in` redirects here. |
| `/form/[token]` | parent | Short form (child name, class, optional mobile, consent). Signed link, expires. Submitting saves everything and queues the app-link message with the login code. |
| `/app` | student | First-login questions, one at a time, then “Picked for you”. Returning students land on “Hi {name}” home, which also has today’s study log. Answers save on every tap; rules can skip questions — changing an earlier answer drops answers that no longer apply. |
| `/admin` | staff | Pipeline of students by stage, with counts. |
| `/admin/students/[id]` | staff | Timeline, answers, messages, contact fixes, pause/resume, resolve escalations. |
| `/admin/questions` | staff | Edit the question set and content picks (plain JSON rules, validated server-side). |
| `/admin/settings` | staff | Reminder hours/limits and message templates. |
| `/admin/demo` | staff | Demo only: fast-forward the clock, reset demo data, mock outbox. |
| `/api/webhooks/razorpay` | Razorpay | Payment enrolment (signature-checked, idempotent). |
| `/api/webhooks/delivery` | provider | Delivery receipts. |
| `/api/cron/tick` | scheduler | Sends due messages. Call every minute with `Authorization: Bearer $CRON_SECRET` — Vercel Cron does this automatically from `vercel.json` (GET); elsewhere use pg_cron + pg_net, a Railway cron job, `node scripts/cron-tick.mjs`, or any external cron (POST). As a fallback for single-instance hosts (e.g. Railway), `instrumentation.ts` also ticks every minute in-process; overlapping runs are safe (locked claims + unique keys). Missed runs lose nothing: due messages just go out on the next tick. |
| `/api/health` | — | Liveness + database time. |

## How the engine works

`lib/engine.ts` is the heart; `lib/onboarding.ts` holds the questions,
content picks and rule matching as pure data/functions (no AI/LLM).

Safety properties, all enforced in SQL/transactions:

- **Never twice** — payments and messages carry unique keys
  (`UNIQUE` in Postgres); webhook replays and retries are harmless.
- **Never lost** — state is saved before sending; locks expire so another
  run can pick a message up after a restart.
- **Never at night** — sends only inside the configured IST hours
  (default 8:00–20:00); anything due later waits for morning.
- **Never the wrong stage** — a student's stage comes from real events
  (enrolled → form submitted → first login → onboarded), and the sender
  re-checks quiet hours and stage right before sending.
- **Retries** — up to 3 attempts with backoff + jitter per channel, then the
  next channel (WhatsApp → SMS → email); if all fail, staff see it under
  “needs attention” and reminders escalate to a CRO call after the limit.

The demo clock (`settings.clock_offset_ms`) fast-forwards time for demos;
regular sessions always use real time so staff are never logged out by it.

## Assumptions, AI stance, and metrics

Assumptions (defaults staff can change in Settings): 6 reminders then stop
and escalate to a CRO call; 7-day form links; 3 tries per channel with
backoff; study-log nudges escalate after 3 quiet days. A payment and a
trial for the same child (same parent phone + child name) are one
onboarding. The “app” is the mobile web page at `/app` — a first code
login is the proof of install, since an APK cannot report itself. Parent
email gets the form link as well as WhatsApp/SMS (not only as a fallback).
Class/mentor sessions are designed for (same messages table, new
`sessions` table) but deliberately not built in v1; daily study logs are.

AI/LLM stance: **no LLM anywhere in v1, deliberately.** Which question
comes next and what content a student may see must be deterministic,
auditable, and never contradict an answer — rules guarantee that, a model
cannot. Where an LLM could earn its place later: summarising a student's
free-text study logs for the CRO, or flagging low-confidence language for
a human call — always as an aid beside the rules, never gating questions,
content eligibility, or sending.

Metrics that would tell us it's working: form completion rate and
median time-to-form; first-login conversion; reminders per onboarded
student and escalations per 100 students; delivery failure rate by
channel; quiet-hours holds; day-1/day-7 retention and study-log streaks;
CRO calls that reach a parent.

## Demo data & mock providers

`npm run db:setup` seeds made-up students by really running the flow
(payments, trials, forms, logins, failures) when the table is empty.
`/admin/demo` can fast-forward to the next message or reset everything.

Payment links: Admin → **Create payment link** (Students or Demo page). With
`RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` set, this creates a real Razorpay
payment link (amount + parent-as-customer + student/parent notes); the
`payment.captured` webhook then enrols the student. Without keys it creates
a signed demo checkout page (`/demo-pay/<token>`, disabled by
`DEMO_MODE=off`) whose Pay button completes through the same signed path.

Mock sender endings (demo page lists them too): numbers ending `0001` are
not on WhatsApp (falls back to SMS), `0002` is an invalid number, `0003`
is busy twice then works, `0004` loses the connection; an email containing
“bounce” bounces.

## Commands

```bash
npm run dev         # local development
npm run db:setup    # apply db/schema.sql + seed settings/questions/staff/demo
npm test            # onboarding rules + reminder-engine tests (node --test)
npm run check       # typecheck + lint + tests
npm run build       # production build
npm run format      # prettier (ts/tsx)
```

## Deploying

**Vercel (app) + hosted Postgres (Supabase/Neon/Railway):** set the env vars
above in Vercel, run `npm run db:setup` once against the hosted database
(locally with that `DATABASE_URL`), deploy. The every-minute cron in
`vercel.json` calls `/api/cron/tick` with your `CRON_SECRET`. Point
`APP_URL` at the production domain.

**Railway (all-in-one):** create a Postgres service and a web service from
this repo (`npm run start` after `npm run build`), set the same env vars
(`DATABASE_URL` from the Postgres service), run `db:setup` once from a
one-off shell, and schedule the tick with a small Railway cron service (or
any external cron) POSTing to `/api/cron/tick` every minute with the
bearer secret. `/api/health` returns 503 when the timer has not run in
5 minutes — wire it to your uptime monitor.

Still manual before real students: connect real WhatsApp/SMS/email
providers in `lib/provider.ts` (the mock sender is the demo stand-in),
verify Razorpay webhook signing with live keys, and get message template
approvals from the providers.

## Key files

- `lib/engine.ts` — enrolment, form, login, answers, reminder tick, staff actions
- `lib/onboarding.ts` — question/content data + pure rule logic
- `lib/db.ts`, `db/schema.sql` — Postgres pool, transactions, schema
- `lib/session.ts`, `lib/token.ts` — signed cookies/links, password hashing
- `lib/demo.ts`, `lib/provider.ts` — seeded demo data, mock message sender
- `app/form/[token]`, `app/app` — parent form and student app
- `app/admin` — staff pipeline, student detail, questions, settings, demo
- `tests/engine.test.ts`, `tests/rules.test.ts` — engine behaviour tests
