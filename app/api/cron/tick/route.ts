import { tick } from '@/lib/engine'
import { same } from '@/lib/token'

export const maxDuration = 60

/** Runs every minute: Vercel Cron (GET, sent with $CRON_SECRET), pg_cron+pg_net, Railway cron service, or any external cron (POST). Two calls at once are safe. */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) throw new Error('CRON_SECRET must be set')
  if (!same(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  return Response.json({ sent: await tick() })
}

export async function GET(request: Request) {
  return handle(request)
}

export async function POST(request: Request) {
  return handle(request)
}
