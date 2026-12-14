import { receipt } from '@/lib/engine'
import { hmac, same } from '@/lib/token'

/** Real WhatsApp, SMS and email providers report here. The signature is an HMAC of the raw body. */
export async function POST(request: Request) {
  const secret = process.env.DELIVERY_WEBHOOK_SECRET
  if (!secret) throw new Error('DELIVERY_WEBHOOK_SECRET must be set')
  const raw = await request.text()
  if (!same(request.headers.get('x-signature') ?? '', hmac(raw, secret))) return Response.json({ result: 'bad_signature' }, { status: 401 })
  let body: { ref?: unknown; status?: unknown; error?: unknown }
  try { body = JSON.parse(raw) } catch { return Response.json({ result: 'not_json' }, { status: 400 }) }
  const { ref, status, error } = body
  if (typeof ref !== 'string' || !/^[0-9a-f-]{36}$/.test(ref) || (status !== 'delivered' && status !== 'failed')) return Response.json({ result: 'bad_request' }, { status: 400 })
  return Response.json({ result: (await receipt(ref, status, typeof error === 'string' ? error.slice(0, 300) : undefined)) ? 'saved' : 'already_known' })
}
