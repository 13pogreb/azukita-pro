import QRCode from 'qrcode'
import { adminDb } from '@/lib/server/telegram'

// Картинка QR-кода билета (для Telegram и для сохранения). Нужен и код, и секрет заказа.
export async function GET(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params
  const token = new URL(request.url).searchParams.get('t') || ''
  if (!/^AZK-[A-Z0-9]{8}$/.test(code) || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return new Response('not found', { status: 404 })
  const db = adminDb()
  const { data: t } = await db.from('tickets').select('order_id').eq('code', code).maybeSingle()
  if (!t) return new Response('not found', { status: 404 })
  const { data: o } = await db.from('ticket_orders').select('token, status').eq('id', t.order_id).maybeSingle()
  if (!o || o.token !== token || !['paid', 'authorized', 'reserved'].includes(o.status)) return new Response('not found', { status: 404 })
  const png = await QRCode.toBuffer(code, { width: 640, margin: 2, errorCorrectionLevel: 'M' })
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=3600' } })
}
