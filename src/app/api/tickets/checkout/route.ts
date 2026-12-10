import { userDb } from '@/lib/server/telegram'
import { TicketError, createTicketCheckout, ticketsCheckoutReady } from '@/lib/server/tickets'
import { MAX_TICKETS_PER_ORDER } from '@/lib/tickets'
import { plain } from '@/lib/server/events/text'

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const headers = { 'Cache-Control': 'private, no-store' }
const json = (data: unknown, status = 200) => Response.json(data, { status, headers })

// Покупка билетов: бронирует места и открывает оплату Stripe. Вход в аккаунт не обязателен.
export async function POST(request: Request) {
  if (!ticketsCheckoutReady()) return json({ error: 'Оплата билетов скоро заработает.' }, 503)
  const body = await request.json().catch(() => null)
  const eventId = body?.eventId
  const rawItems: unknown = body?.items
  if (typeof eventId !== 'string' || !uuid.test(eventId) || !Array.isArray(rawItems) || !rawItems.length || rawItems.length > 10)
    return json({ error: 'Выберите билеты.' }, 400)
  const items = []
  for (const it of rawItems as { type_id?: unknown; qty?: unknown }[]) {
    const qty = Number(it?.qty)
    if (typeof it?.type_id !== 'string' || !uuid.test(it.type_id) || !Number.isInteger(qty) || qty < 1 || qty > MAX_TICKETS_PER_ORDER)
      return json({ error: 'Выберите билеты ещё раз.' }, 400)
    items.push({ type_id: it.type_id, qty })
  }
  let company: { name: string; nif: string; address: string } | null = null
  if (body?.company) {
    const name = plain(String(body.company.name || ''), 200) || ''
    const nif = (plain(String(body.company.nif || ''), 30) || '').toUpperCase().replace(/[\s-]/g, '')
    const address = plain(String(body.company.address || ''), 300) || ''
    if (!name || !address || !/^[A-Z0-9]{8,12}$/.test(nif)) return json({ error: 'Для фактуры на компанию укажите название, NIF/CIF и адрес.' }, 400)
    company = { name, nif, address }
  }
  const payMode = body?.payMode === 'cash' ? 'cash' : 'card'
  let buyer: { name: string; phone: string } | null = null
  if (body?.buyer) {
    const name = plain(String(body.buyer.name || ''), 120) || ''
    const phone = (plain(String(body.buyer.phone || ''), 40) || '').replace(/[^\d+ ()-]/g, '')
    if (name || phone) {
      if (!name || phone.replace(/\D/g, '').length < 7) return json({ error: 'Укажите имя и телефон.' }, 400)
      buyer = { name, phone }
    }
  }
  try {
    const supabase = await userDb()
    const { data: { user } } = await supabase.auth.getUser()
    const { url } = await createTicketCheckout({ eventId, items, company, userId: user?.id || null, email: user?.email || null, payMode, buyer })
    return json({ url })
  } catch (error) {
    if (error instanceof TicketError) return json({ error: error.message }, 409)
    const detail = error instanceof Error ? error.message.slice(0, 300) : typeof error
    console.error('Tickets checkout failed', { detail })
    // Администратору показываем техническую причину, чтобы быстро её исправить
    let isAdmin = false
    try {
      const { data } = await (await userDb()).rpc('is_current_user_admin')
      isAdmin = data === true
    } catch {}
    return json({ error: 'Не удалось открыть оплату. Попробуйте ещё раз.' + (isAdmin ? ` (для админа: ${detail})` : '') }, 502)
  }
}
