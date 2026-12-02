import type { NextRequest } from 'next/server'
import { adminDb } from '@/lib/server/telegram'
import { escapeHtml, isGoneChatError, restaurantBotApi, restaurantBotConfigured } from '@/lib/server/restaurantBot'

// Вызов официанта или счёта со стола. Работает только с секретным кодом стола из QR,
// и не чаще одного раза в 2 минуты с одного стола.
const PAUSE_MS = 2 * 60 * 1000
const TOKEN_RE = /^[0-9a-f]{32}$/

const KINDS: Record<string, string> = {
  waiter: '🙋 Зовут официанта',
  bill_cash: '🧾 Просят счёт — оплата НАЛИЧНЫМИ 💶',
  bill_card: '🧾 Просят счёт — оплата КАРТОЙ 💳',
}

async function findTable(token: string) {
  const db = adminDb()
  const { data } = await db
    .from('restaurant_tables')
    .select('id, number, last_call_at, restaurant_id, restaurant:restaurants!inner(id, slug, name, is_published)')
    .eq('token', token)
    .maybeSingle()
  return data as unknown as {
    id: string
    number: number
    last_call_at: string | null
    restaurant_id: string
    restaurant: { id: string; slug: string; name: string; is_published: boolean }
  } | null
}

// Номер стола по коду из QR (чтобы показать «Стол 5»)
export async function GET(request: NextRequest) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ error: 'not_configured' }, { status: 503 })
  const token = request.nextUrl.searchParams.get('t') || ''
  if (!TOKEN_RE.test(token)) return Response.json({ error: 'bad_token' }, { status: 400 })
  const table = await findTable(token)
  if (!table) return Response.json({ error: 'not_found' }, { status: 404 })
  return Response.json({ table: table.number, slug: table.restaurant.slug, restaurantId: table.restaurant_id })
}

export async function POST(request: NextRequest) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ error: 'not_configured' }, { status: 503 })
  const body = await request.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token : ''
  const kind = typeof body?.kind === 'string' ? body.kind : ''
  if (!TOKEN_RE.test(token) || !KINDS[kind]) return Response.json({ error: 'bad_request' }, { status: 400 })

  const table = await findTable(token)
  if (!table || !table.restaurant.is_published) return Response.json({ error: 'not_found' }, { status: 404 })

  // Пауза 2 минуты: занимаем стол одной командой, чтобы два нажатия подряд не прошли оба
  const db = adminDb()
  const now = new Date()
  const border = new Date(now.getTime() - PAUSE_MS).toISOString()
  const { data: claimed } = await db
    .from('restaurant_tables')
    .update({ last_call_at: now.toISOString() })
    .eq('id', table.id)
    .or(`last_call_at.is.null,last_call_at.lt."${border}"`)
    .select('id')
  if (!claimed?.length) {
    const last = table.last_call_at ? new Date(table.last_call_at).getTime() : now.getTime()
    const wait = Math.max(1, Math.ceil((last + PAUSE_MS - now.getTime()) / 1000))
    return Response.json({ ok: false, reason: 'too_soon', wait })
  }

  await db.from('restaurant_table_calls').insert({
    restaurant_id: table.restaurant_id,
    table_number: table.number,
    kind,
  })

  if (!restaurantBotConfigured()) return Response.json({ ok: true, delivered: false })
  const { data: tg } = await db
    .from('restaurant_telegram')
    .select('chat_id')
    .eq('restaurant_id', table.restaurant_id)
    .maybeSingle()
  if (!tg?.chat_id) return Response.json({ ok: true, delivered: false })

  const time = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })
  try {
    await restaurantBotApi('sendMessage', {
      chat_id: tg.chat_id,
      parse_mode: 'HTML',
      text: `<b>Стол ${table.number}</b> · ${time}\n${KINDS[kind]}\n<i>${escapeHtml(table.restaurant.name)}</i>`,
      reply_markup: { inline_keyboard: [[{ text: '✅ Иду', callback_data: 'ack' }]] },
    })
  } catch (e) {
    if (isGoneChatError(e)) {
      await db
        .from('restaurant_telegram')
        .update({ chat_id: null, chat_title: null, linked_at: null })
        .eq('restaurant_id', table.restaurant_id)
    }
    console.error('restaurant call', e)
    return Response.json({ ok: true, delivered: false })
  }
  return Response.json({ ok: true, delivered: true })
}
