/**
 * Every minute, send due messages. The engine claims rows with SKIP LOCKED
 * and unique message keys, so overlapping runs (this ticker, Vercel Cron,
 * pg_cron, a manual POST /api/cron/tick) cannot send anything twice.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const g = globalThis as { tickTimer?: ReturnType<typeof setInterval> }
  if (g.tickTimer) return
  const { tick } = await import('./lib/engine')
  const run = () => tick().catch(() => {})
  const first = setTimeout(run, 1_000)
  first.unref?.()
  g.tickTimer = setInterval(run, 60_000)
  g.tickTimer.unref?.()
}
