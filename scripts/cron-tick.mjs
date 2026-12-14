// Call POST /api/cron/tick once. For external schedulers (cron-job.org,
// pg_cron + pg_net, a Railway cron job) running every minute:
//   APP_URL=https://your-domain CRON_SECRET=... node scripts/cron-tick.mjs
const base = process.env.APP_URL
const secret = process.env.CRON_SECRET
if (!base || !secret) {
  console.error('APP_URL and CRON_SECRET must be set')
  process.exit(1)
}
const response = await fetch(`${base.replace(/\/$/, '')}/api/cron/tick`, {
  method: 'POST',
  headers: { authorization: `Bearer ${secret}` },
})
console.log(response.status, await response.text())
if (!response.ok) process.exit(1)
