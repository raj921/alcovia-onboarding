# Alcovia onboarding

Live: https://alcovia-production-4118c585.up.railway.app · staff login `admin@example.com` / `alcovia-demo` (made-up data only). Students log in with the code from their app-link message; every message is in **Admin → Demo → Outbox**, which also has the fast-forward clock and test payments.

## Run locally

Needs Node 22.18+ and Postgres. Put these in `.env.local`: `DATABASE_URL`, `APP_SECRET`, `CRON_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `DELIVERY_WEBHOOK_SECRET`, `APP_URL` (optional: `ADMIN_PASSWORD`, `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`, and `DEMO_MODE=off` for real use).

```bash
npm install
npm run db:setup   # schema, settings, questions, sample students
npm run dev        # http://localhost:3000
npm test           # engine and rules tests (needs a database named alcovia_test)
```

A built-in timer sends due messages every minute. Any outside scheduler can also call `POST /api/cron/tick` with `Authorization: Bearer $CRON_SECRET`; two runs at once are safe.

## Assumptions

- WhatsApp, SMS and email are mocked. The form link goes to the parent by phone (WhatsApp, then SMS) **and** by email; the app link goes by phone, with email as the fallback.
- Messages go out only 8 AM–8 PM IST. Reminders come every 4 hours, at most 6, then the CRO is asked to call; staff change these in Settings. Form links last 7 days.
- A payment and a trial for the same child (same parent phone and child name) are one onboarding.
- The "app" is the web page `/app`. The first login with the code is the proof that it is installed.
- Questions follow rules, not an LLM, so answers can never contradict each other. Staff edit them in Admin → Questions.
- Study-log nudges are built. Class and mentor sessions are not (explained in the video).
- `/api/health` returns 503 when the database is down or the timer has not run for 5 minutes.
