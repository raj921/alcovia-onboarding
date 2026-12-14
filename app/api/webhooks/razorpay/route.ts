import { after } from 'next/server'
import { tick } from '@/lib/engine'
import { receivePayment } from '@/lib/razorpay'

export const maxDuration = 60

export async function POST(request: Request) {
  const { status, result } = await receivePayment(await request.text(), request.headers.get('x-razorpay-signature') ?? '')
  if (result === 'started') after(() => tick())
  return Response.json({ result }, { status })
}
