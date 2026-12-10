import { connection } from 'next/server'
import { adminDb } from '@/lib/server/telegram'

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

// Живой остаток мест (страница события кешируется, а остаток нужен точный)
export async function GET(request: Request) {
  await connection()
  const id = new URL(request.url).searchParams.get('event') || ''
  if (!uuid.test(id) || !process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ types: [] }, { status: 400 })
  const db = adminDb()
  const [{ data: e }, { data: types }] = await Promise.all([
    db.from('events').select('id, moderation_status, tickets_enabled, tickets_status, min_guests').eq('id', id).maybeSingle(),
    db.from('ticket_types').select('id, taken, capacity').eq('event_id', id).eq('active', true),
  ])
  if (!e || e.moderation_status !== 'approved' || !e.tickets_enabled) return Response.json({ types: [] }, { status: 404 })
  let guests = 0
  if (e.min_guests) {
    const { data } = await db.from('ticket_orders').select('guests').eq('event_id', id).in('status', ['paid', 'authorized'])
    guests = (data || []).reduce((s, r) => s + Number(r.guests || 0), 0)
  }
  return Response.json(
    { status: e.tickets_status, guests, types: (types || []).map((t) => ({ id: t.id, left: Math.max(0, t.capacity - t.taken) })) },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
