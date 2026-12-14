import { rows } from '@/lib/db'

export const dynamic = 'force-dynamic'

/** For an uptime monitor: 503 when the database is down or the message timer has stopped. */
export async function GET() {
  try {
    const [r] = await rows("select last_tick_at > now() - interval '5 minutes' as timer from settings")
    return Response.json({ database: true, timer: Boolean(r?.timer) }, { status: r?.timer ? 200 : 503 })
  } catch {
    return Response.json({ database: false, timer: false }, { status: 503 })
  }
}
