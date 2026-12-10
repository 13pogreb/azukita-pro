// AZUKITA Tickets на сервере: оплата Stripe, порог «от N гостей», фактуры, возвраты, Telegram.
// Все записи в базу — только через секретный ключ (adminDb), браузер к этим таблицам доступа не имеет.

import { randomBytes } from 'node:crypto'
import { revalidateTag } from 'next/cache'
import { adminDb, botUsername, telegramApi, telegramConfigured } from '@/lib/server/telegram'
import { stripeApi, stripeSession, type StripeSession } from '@/lib/server/stripe'
import { digitalOrigin } from '@/lib/server/digital'
import { eventPath, formatEventWhen, eventPlace, type PublicEvent } from '@/lib/events'
import {
  MAX_TICKETS_PER_ORDER,
  MAX_FREE_PER_ORDER,
  TICKETS_PURPOSE,
  TICKET_EVENT_COLUMNS,
  CASH_EVENT_COLUMNS,
  cashDeposit,
  euros,
  invoiceLabel,
  salesState,
  splitVat,
  type CashOptions,
  type OrderItem,
  type PayMode,
  type TicketEventFields,
  type TicketType,
} from '@/lib/tickets'
import { truncate } from '@/lib/site'

type Db = ReturnType<typeof adminDb>
export type TicketEvent = PublicEvent & TicketEventFields & Partial<CashOptions> & { moderation_status: string }

export const EVENT_SELECT =
  'id, slug, title, original_title, summary_ru, language, category, country, province, city, venue_name, address, lat, lng, starts_at, ends_at, time_unknown, timezone, is_free, price_min, price_max, currency, price_text, image_url, image_credit, source_url, ticket_url, organizer_name, origin, source_name, event_status, archived, updated_at, moderation_status, ' +
  TICKET_EVENT_COLUMNS

/** Авторизация на карте живёт 7 дней: заморозку держим не дольше 6,5 дня. */
const MAX_HOLD_MS = 6.5 * 24 * 3600_000

/** Оплата билетов может работать: ключи на месте, в продакшене — живой ключ. */
export function ticketsCheckoutReady() {
  const key = process.env.STRIPE_SECRET_KEY || ''
  if (!process.env.STRIPE_WEBHOOK_SECRET || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false
  if (process.env.VERCEL_ENV === 'production') return process.env.STRIPE_LIVE_ENABLED === 'true' && /^(sk|rk)_live_/.test(key)
  return /^(sk|rk)_test_/.test(key)
}

export function ticketsOrigin() {
  return digitalOrigin()
}

export function orderUrl(token: string) {
  return ticketsOrigin() + '/tickets/order/' + token
}

function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = randomBytes(8)
  let s = ''
  for (const b of bytes) s += abc[b % abc.length]
  return 'AZK-' + s
}

export async function loadTicketEvent(db: Db, id: string): Promise<TicketEvent | null> {
  const full = await db.from('events').select(EVENT_SELECT + ', ' + CASH_EVENT_COLUMNS).eq('id', id).maybeSingle()
  // supabase/tickets-cash.sql ещё не запущен — работаем без оплаты на кассе
  const { data } = full.error ? await db.from('events').select(EVENT_SELECT).eq('id', id).maybeSingle() : full
  return (data as unknown as TicketEvent) || null
}

/** Нужна ли заморозка (ручное списание): есть порог, и он ещё не набран. */
function needsHold(e: TicketEvent) {
  return Boolean(e.min_guests) && e.tickets_status === 'on_sale'
}

/** Заморозку можно держать только до решения по порогу, и не дольше 6,5 дня. */
export function holdTooEarly(e: Pick<TicketEvent, 'min_guests' | 'decision_at' | 'tickets_status'>, now: number) {
  if (!e.min_guests || e.tickets_status !== 'on_sale' || !e.decision_at) return false
  return new Date(e.decision_at).getTime() - now > MAX_HOLD_MS
}

export class TicketError extends Error {}

// ---------------------------------------------------------------------------
// Оплата
// ---------------------------------------------------------------------------

export async function createTicketCheckout(input: {
  eventId: string
  items: { type_id: string; qty: number }[]
  company?: { name: string; nif: string; address: string } | null
  userId: string | null
  email: string | null
  payMode?: PayMode
  buyer?: { name: string; phone: string } | null
}) {
  const db = adminDb()
  const e = await loadTicketEvent(db, input.eventId)
  const now = Date.now()
  if (!e || e.moderation_status !== 'approved' || e.archived) throw new TicketError('Мероприятие не найдено.')
  const state = salesState(e, now)
  if (state === 'soon') throw new TicketError('Продажи ещё не открылись.')
  if (state !== 'open') throw new TicketError('Продажа билетов закрыта.')
  const hold = needsHold(e)
  if (hold && !e.decision_at) throw new TicketError('Продажи ещё не открылись.')
  if (hold && holdTooEarly(e, now)) throw new TicketError('Продажи откроются за неделю до решения о проведении.')

  const { data: typeRows } = await db.from('ticket_types').select('*').eq('event_id', e.id).eq('active', true)
  const types = new Map(((typeRows || []) as TicketType[]).map((t) => [t.id, t]))
  const items: OrderItem[] = []
  const seen = new Set<string>()
  for (const it of input.items) {
    const t = types.get(it.type_id)
    const qty = Math.floor(Number(it.qty))
    if (!t || seen.has(t.id) || !(qty >= 1)) throw new TicketError('Выберите билеты ещё раз.')
    seen.add(t.id)
    items.push({ type_id: t.id, name: t.name, qty, price_cents: t.price_cents, seats: t.seats })
  }
  const quantity = items.reduce((s, i) => s + i.qty, 0)
  if (!quantity || quantity > MAX_TICKETS_PER_ORDER) throw new TicketError(`За один раз можно купить от 1 до ${MAX_TICKETS_PER_ORDER} билетов.`)
  const guests = items.reduce((s, i) => s + i.qty * i.seats, 0)
  const amount = items.reduce((s, i) => s + i.qty * i.price_cents, 0)
  const { base, vat } = splitVat(amount, e.vat_rate)
  // Всё бесплатно — это регистрация: без Stripe и без фактуры
  const freeRegistration = amount === 0
  const cash = input.payMode === 'cash' && !freeRegistration
  if (cash && !e.cash_enabled) throw new TicketError('Оплата на кассе для этого мероприятия недоступна.')
  // Наличными: онлайн только депозит (может быть 0 — бесплатная бронь), остальное на кассе
  const online = cash ? cashDeposit(amount, guests, e.cash_deposit_cents ?? 0) : amount
  const freeReserve = (cash && online === 0) || freeRegistration
  if (freeReserve) {
    if (!input.userId) throw new TicketError(freeRegistration ? 'Чтобы зарегистрироваться, войдите на сайт.' : 'Чтобы забронировать без оплаты, войдите на сайт.')
    if (!input.buyer?.name || !input.buyer.phone) throw new TicketError('Укажите имя и телефон.')
  }
  if (freeRegistration) {
    if (quantity > MAX_FREE_PER_ORDER) throw new TicketError(`На одну регистрацию не больше ${MAX_FREE_PER_ORDER} мест.`)
    const { data: mine } = await db
      .from('ticket_orders')
      .select('token')
      .eq('event_id', e.id)
      .eq('user_id', input.userId!)
      .eq('amount_cents', 0)
      .eq('status', 'reserved')
      .limit(1)
    if (mine?.length) return { url: orderUrl(mine[0].token) }
  }

  const { data: reserved, error: reserveError } = await db.rpc('tickets_reserve', {
    p_event: e.id,
    p_items: items.map((i) => ({ type_id: i.type_id, qty: i.qty })),
  })
  if (reserveError) throw reserveError
  if (!reserved) throw new TicketError('Столько мест уже нет. Уменьшите количество.')

  const token = randomBytes(18).toString('base64url')
  const { data: order, error } = await db
    .from('ticket_orders')
    .insert({
      token,
      event_id: e.id,
      items,
      quantity,
      guests,
      amount_cents: amount,
      base_cents: base,
      vat_cents: vat,
      vat_rate: e.vat_rate,
      capture_manual: hold && !freeReserve,
      pay_mode: cash ? 'cash' : 'card',
      online_cents: online,
      cash_due_cents: amount - online,
      ...(freeReserve ? { status: 'reserved', buyer_name: input.buyer!.name, phone: input.buyer!.phone } : {}),
      ...(input.buyer?.name && !freeReserve ? { buyer_name: input.buyer.name, phone: input.buyer.phone || null } : {}),
      user_id: input.userId,
      email: input.email,
      company_name: input.company?.name || null,
      company_nif: input.company?.nif || null,
      company_address: input.company?.address || null,
    })
    .select('id')
    .single()
  if (error || !order) {
    await releaseItems(db, e.id, items)
    throw error || new Error('order insert failed')
  }

  if (freeReserve) {
    try {
      await createTickets(db, order.id, e.id, items)
    } catch (err) {
      await db.rpc('tickets_release', { p_order: order.id, p_new_status: 'cancelled' })
      throw err
    }
    revalidateTag('events', 'max')
    return { url: orderUrl(token) }
  }

  try {
    const site = ticketsOrigin()
    const p = new URLSearchParams({
      mode: 'payment',
      'metadata[purpose]': TICKETS_PURPOSE,
      'metadata[order_id]': order.id,
      'metadata[amount_cents]': String(online),
      client_reference_id: order.id,
      // Ссылка на билет попадает в чек Stripe, который приходит покупателю на почту
      'payment_intent_data[description]': truncate(
        cash
          ? `AZUKITA Tickets: ${e.title} | Бронь: ${orderUrl(token)} | Депозит EUR ${(online / 100).toFixed(2)}, на кассе наличными EUR ${((amount - online) / 100).toFixed(2)}`
          : `AZUKITA Tickets: ${e.title} | Билет: ${orderUrl(token)} | Base imponible EUR ${(base / 100).toFixed(2)} | IVA ${e.vat_rate}% EUR ${(vat / 100).toFixed(2)}`,
        900
      ),
      'payment_intent_data[metadata][order_id]': order.id,
      'payment_intent_data[metadata][purpose]': TICKETS_PURPOSE,
      'custom_text[submit][message]': hold
        ? `Сейчас деньги только заморозятся. Спишем их, когда наберётся ${e.min_guests} гостей. Если не наберётся, заморозка снимется сама.`
        : cash
          ? `Это депозит за бронь. Остаток ${euros(amount - online)} оплатите наличными на кассе. Депозит входит в цену билета.`
          : 'Билет с QR-кодом откроется сразу после оплаты. Цена включает IVA.',
      'phone_number_collection[enabled]': 'true',
      'billing_address_collection': 'auto',
      locale: 'auto',
      'adaptive_pricing[enabled]': 'false',
      'allowed_payment_method_types[0]': 'card',
      expires_at: String(Math.floor(now / 1000) + 31 * 60),
      success_url: site + '/tickets/order/' + token + '?paid=1',
      cancel_url: site + eventPath(e.slug) + '?cancelled=1',
    })
    if (hold) p.set('payment_intent_data[capture_method]', 'manual')
    if (cash) {
      p.set('line_items[0][quantity]', '1')
      p.set('line_items[0][price_data][currency]', 'eur')
      p.set('line_items[0][price_data][unit_amount]', String(online))
      p.set('line_items[0][price_data][product_data][name]', truncate(`Депозит за бронь: ${e.title}`, 250))
      p.set(
        'line_items[0][price_data][product_data][description]',
        truncate(`${items.map((i) => `${i.name} × ${i.qty}`).join(', ')}. На кассе наличными: ${euros(amount - online)}. ${formatEventWhen(e)}`, 300)
      )
    }
    if (!cash) items.forEach((it, i) => {
      p.set(`line_items[${i}][quantity]`, String(it.qty))
      p.set(`line_items[${i}][price_data][currency]`, 'eur')
      p.set(`line_items[${i}][price_data][unit_amount]`, String(it.price_cents))
      p.set(`line_items[${i}][price_data][product_data][name]`, truncate(`${e.title} · ${it.name}`, 250))
      p.set(`line_items[${i}][price_data][product_data][description]`, truncate(`${formatEventWhen(e)} · ${eventPlace(e) || ''}`, 300))
      if (e.image_url?.startsWith('https://')) p.set(`line_items[${i}][price_data][product_data][images][0]`, e.image_url)
    })
    if (input.email) p.set('customer_email', input.email)
    if (input.userId) p.set('metadata[user_id]', input.userId)
    const session = await stripeApi<StripeSession>('checkout/sessions', p, 'azukita-tickets-' + order.id)
    if (!session.url) throw new Error('Missing checkout url')
    await db.from('ticket_orders').update({ stripe_session_id: session.id }).eq('id', order.id)
    return { url: session.url }
  } catch (err) {
    await db.rpc('tickets_release', { p_order: order.id, p_new_status: 'expired' })
    throw err
  }
}

type FullSession = StripeSession & {
  payment_intent?: string | null
  customer_details?: { email?: string | null; name?: string | null; phone?: string | null } | null
}

/** Выдаёт номер фактуры заказа (один раз). */
async function issueInvoice(db: Db, orderId: string) {
  const { data: o } = await db.from('ticket_orders').select('id, invoice_number, company_nif').eq('id', orderId).maybeSingle()
  if (!o || o.invoice_number) return
  const year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Madrid', year: 'numeric' }).format(new Date()))
  const series = o.company_nif ? 'F' : 'T'
  const { data: n, error } = await db.rpc('tickets_next_invoice', { p_series: series, p_year: year })
  if (error || !n) throw error || new Error('invoice counter')
  await db
    .from('ticket_orders')
    .update({ invoice_series: series, invoice_year: year, invoice_number: n, invoice_issued_at: new Date().toISOString() })
    .eq('id', orderId)
    .is('invoice_number', null)
}

async function createTickets(db: Db, orderId: string, eventId: string, items: OrderItem[]) {
  const { count } = await db.from('tickets').select('id', { count: 'exact', head: true }).eq('order_id', orderId)
  if (count) return
  const rows = items.flatMap((it) =>
    Array.from({ length: it.qty }, () => ({ order_id: orderId, event_id: eventId, ticket_type_id: it.type_id, type_name: it.name, seats: it.seats, code: newCode() }))
  )
  const { error } = await db.from('tickets').insert(rows)
  if (error) throw error
}

/**
 * Обрабатывает сессию Stripe (webhook или страница заказа). Повторный вызов безопасен.
 * true — заказ записан, false — сессия не наша или не совпадает.
 */
export async function fulfilTicketSession(s: FullSession): Promise<boolean> {
  const m = s.metadata || {}
  if (m.purpose !== TICKETS_PURPOSE || s.mode !== 'payment' || s.currency !== 'eur' || s.status !== 'complete') return false
  const db = adminDb()
  const { data: o } = await db.from('ticket_orders').select('*').eq('id', m.order_id || '').maybeSingle()
  const charged = o?.online_cents ?? o?.amount_cents
  if (!o || o.stripe_session_id !== s.id || s.amount_total !== charged || Number(m.amount_cents) !== charged) return false
  const paid = s.payment_status === 'paid'
  const authorized = !paid && o.capture_manual && s.payment_status === 'unpaid'
  if (!paid && !authorized) return true
  if (o.status === 'paid' || o.status === 'authorized' || o.status === 'refunded' || o.status === 'cancelled') {
    return true
  }
  if (o.status === 'expired') {
    // Оплата пришла после того, как место освободилось: возвращаем деньги, чтобы не продать лишнее
    if (s.payment_intent) {
      await (paid
        ? stripeApi('refunds', new URLSearchParams({ payment_intent: s.payment_intent }), 'azk-late-' + o.id)
        : stripeApi(`payment_intents/${s.payment_intent}/cancel`, new URLSearchParams({}), 'azk-late-' + o.id)
      ).catch(() => null)
    }
    return true
  }
  const d = s.customer_details || {}
  const { error } = await db
    .from('ticket_orders')
    .update({
      status: paid ? 'paid' : 'authorized',
      paid_at: paid ? new Date().toISOString() : null,
      stripe_payment_intent: s.payment_intent || null,
      email: o.email || d.email || null,
      buyer_name: d.name ? truncate(d.name, 120) : o.buyer_name,
      phone: d.phone ? truncate(d.phone, 40) : o.phone,
    })
    .eq('id', o.id)
    .eq('status', 'pending')
  if (error) throw error
  await createTickets(db, o.id, o.event_id, o.items as OrderItem[])
  if (paid) await issueInvoice(db, o.id)
  await checkThreshold(db, o.event_id)
  revalidateTag('events', 'max')
  return true
}

export async function fulfilBySessionId(sessionId: string) {
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) return false
  const s = (await stripeSession('/' + encodeURIComponent(sessionId))) as FullSession
  return fulfilTicketSession(s)
}

/** Сессия истекла или оплата не прошла: освобождаем места. */
export async function expireTicketSession(s: StripeSession) {
  if (s.metadata?.purpose !== TICKETS_PURPOSE || !s.metadata.order_id) return
  const db = adminDb()
  const { data: o } = await db.from('ticket_orders').select('id, status, stripe_session_id').eq('id', s.metadata.order_id).maybeSingle()
  if (!o || o.status !== 'pending' || o.stripe_session_id !== s.id) return
  await db.rpc('tickets_release', { p_order: o.id, p_new_status: 'expired' })
  revalidateTag('events', 'max')
}

// ---------------------------------------------------------------------------
// Порог «от N гостей»
// ---------------------------------------------------------------------------

async function guestsCount(db: Db, eventId: string) {
  const { data } = await db.from('ticket_orders').select('guests').eq('event_id', eventId).in('status', ['paid', 'authorized'])
  return (data || []).reduce((s, r) => s + Number(r.guests || 0), 0)
}

/** Списываем замороженные деньги всех заказов мероприятия. */
async function captureAll(db: Db, eventId: string) {
  const { data: orders } = await db.from('ticket_orders').select('id, stripe_payment_intent').eq('event_id', eventId).eq('status', 'authorized')
  let failed = 0
  for (const o of orders || []) {
    try {
      if (!o.stripe_payment_intent) throw new Error('no intent')
      await stripeApi(`payment_intents/${o.stripe_payment_intent}/capture`, new URLSearchParams({}), 'azk-capture-' + o.id)
      await db.from('ticket_orders').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', o.id).eq('status', 'authorized')
      await issueInvoice(db, o.id)
    } catch {
      failed++
      // Заморозка истекла или карта отклонена: освобождаем места этого заказа
      await db.rpc('tickets_release', { p_order: o.id, p_new_status: 'cancelled' })
    }
  }
  return failed
}

/** Проверяет порог после каждой оплаты: набрали — подтверждаем и списываем. */
export async function checkThreshold(db: Db, eventId: string) {
  const e = await loadTicketEvent(db, eventId)
  if (!e || !e.min_guests || e.tickets_status !== 'on_sale') return
  if ((await guestsCount(db, eventId)) < e.min_guests) return
  const { data: updated } = await db.from('events').update({ tickets_status: 'confirmed' }).eq('id', eventId).eq('tickets_status', 'on_sale').select('id')
  if (updated?.length) await captureAll(db, eventId)
}

/** Решение по порогу в срок: набрали — проводим, нет — снимаем заморозку у всех. */
export async function decideEvent(db: Db, eventId: string, force = false) {
  const e = await loadTicketEvent(db, eventId)
  if (!e || !e.min_guests || e.tickets_status !== 'on_sale') return { result: 'skip' as const }
  if (!force && (!e.decision_at || new Date(e.decision_at).getTime() > Date.now())) return { result: 'skip' as const }
  const guests = await guestsCount(db, eventId)
  if (guests >= e.min_guests) {
    await db.from('events').update({ tickets_status: 'confirmed' }).eq('id', eventId).eq('tickets_status', 'on_sale')
    await captureAll(db, eventId)
    return { result: 'confirmed' as const, guests }
  }
  await db.from('events').update({ tickets_status: 'failed' }).eq('id', eventId).eq('tickets_status', 'on_sale')
  const { data: orders } = await db.from('ticket_orders').select('id, stripe_payment_intent, telegram_chat_id').eq('event_id', eventId).in('status', ['authorized', 'pending', 'reserved'])
  for (const o of orders || []) {
    if (o.stripe_payment_intent) {
      await stripeApi(`payment_intents/${o.stripe_payment_intent}/cancel`, new URLSearchParams({}), 'azk-cancel-' + o.id).catch(() => null)
    }
    await db.rpc('tickets_release', { p_order: o.id, p_new_status: 'cancelled' })
    if (o.telegram_chat_id) {
      await sendTelegram(o.telegram_chat_id, `К сожалению, «${e.title}» не набрало ${e.min_guests} гостей и не состоится. Заморозка с карты снята, деньги не списаны.`).catch(() => null)
    }
  }
  revalidateTag('events', 'max')
  return { result: 'failed' as const, guests }
}

// ---------------------------------------------------------------------------
// Возвраты и отмена
// ---------------------------------------------------------------------------

async function issueRectificativa(db: Db, orderId: string) {
  const { data: o } = await db.from('ticket_orders').select('invoice_number, rect_number').eq('id', orderId).maybeSingle()
  if (!o?.invoice_number || o.rect_number) return
  const year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Madrid', year: 'numeric' }).format(new Date()))
  const { data: n } = await db.rpc('tickets_next_invoice', { p_series: 'R', p_year: year })
  if (n) await db.from('ticket_orders').update({ rect_number: n, rect_year: year, rect_issued_at: new Date().toISOString() }).eq('id', orderId).is('rect_number', null)
}

/** Возврат одного заказа: оплачено — refund 100%, заморожено — снимаем заморозку. */
export async function refundOrder(db: Db, orderId: string) {
  const { data: o } = await db.from('ticket_orders').select('id, status, stripe_payment_intent').eq('id', orderId).maybeSingle()
  if (!o) throw new TicketError('Заказ не найден')
  if (o.status === 'paid') {
    if (!o.stripe_payment_intent) throw new TicketError('У заказа нет платежа Stripe')
    await stripeApi('refunds', new URLSearchParams({ payment_intent: o.stripe_payment_intent, reason: 'requested_by_customer' }), 'azk-refund-' + o.id)
    await db.rpc('tickets_release', { p_order: o.id, p_new_status: 'refunded' })
    await issueRectificativa(db, o.id)
  } else if (o.status === 'reserved') {
    await db.rpc('tickets_release', { p_order: o.id, p_new_status: 'cancelled' })
  } else if (o.status === 'authorized' || o.status === 'pending') {
    if (o.stripe_payment_intent) {
      await stripeApi(`payment_intents/${o.stripe_payment_intent}/cancel`, new URLSearchParams({}), 'azk-cancel-' + o.id).catch(() => null)
    }
    await db.rpc('tickets_release', { p_order: o.id, p_new_status: o.status === 'pending' ? 'expired' : 'cancelled' })
  } else {
    throw new TicketError('Этот заказ уже закрыт')
  }
  revalidateTag('events', 'max')
}

/** Отмена мероприятия: всем возврат, в афише «Отменено». */
export async function cancelTicketEvent(db: Db, eventId: string) {
  const e = await loadTicketEvent(db, eventId)
  if (!e) throw new TicketError('Мероприятие не найдено')
  await db.from('events').update({ tickets_status: 'cancelled', event_status: 'cancelled', admin_edited: true }).eq('id', eventId)
  const { data: orders } = await db.from('ticket_orders').select('id, telegram_chat_id').eq('event_id', eventId).in('status', ['paid', 'authorized', 'pending', 'reserved'])
  let done = 0
  let failed = 0
  for (const o of orders || []) {
    try {
      await refundOrder(db, o.id)
      done++
      if (o.telegram_chat_id) {
        await sendTelegram(o.telegram_chat_id, `«${e.title}» отменено. Мы вернули деньги за билеты: на карте они появятся в течение 5–10 дней. Извините!`).catch(() => null)
      }
    } catch {
      failed++
    }
  }
  revalidateTag('events', 'max')
  return { done, failed }
}

/** Возвращает места, если заказ не удалось записать. */
async function releaseItems(db: Db, eventId: string, items: OrderItem[]) {
  for (const it of items) {
    const { data: t } = await db.from('ticket_types').select('taken').eq('id', it.type_id).maybeSingle()
    if (t) await db.from('ticket_types').update({ taken: Math.max(0, t.taken - it.qty) }).eq('id', it.type_id)
  }
  void eventId
}

/** На кассе получили наличные: отмечаем и выдаём фактуру на эту сумму. */
export async function markCashPaid(db: Db, orderId: string, by: string) {
  const { data: o } = await db.from('ticket_orders').select('id, status, cash_due_cents, cash_paid_at, company_nif').eq('id', orderId).maybeSingle()
  if (!o) throw new TicketError('Заказ не найден')
  if (!['paid', 'authorized', 'reserved'].includes(o.status)) throw new TicketError('Заказ закрыт')
  if (!o.cash_due_cents || o.cash_paid_at) return { already: true }
  const year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Madrid', year: 'numeric' }).format(new Date()))
  const series = o.company_nif ? 'F' : 'T'
  const { data: n, error } = await db.rpc('tickets_next_invoice', { p_series: series, p_year: year })
  if (error || !n) throw error || new Error('invoice counter')
  const now = new Date().toISOString()
  await db
    .from('ticket_orders')
    .update({ cash_paid_at: now, cash_paid_by: by, cash_invoice_series: series, cash_invoice_year: year, cash_invoice_number: n, cash_invoice_issued_at: now })
    .eq('id', orderId)
    .is('cash_paid_at', null)
  return { already: false }
}

// ---------------------------------------------------------------------------
// Telegram
// ---------------------------------------------------------------------------

async function sendTelegram(chatId: number, text: string, replyMarkup?: Record<string, unknown>) {
  if (!telegramConfigured()) return
  await telegramApi('sendMessage', { chat_id: chatId, text, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) })
}

export async function telegramTicketLink(token: string) {
  if (!telegramConfigured()) return null
  try {
    return `https://t.me/${await botUsername()}?start=tk_${token}`
  } catch {
    return null
  }
}

/** Бот получил /start tk_<token>: привязываем чат к заказу и присылаем билеты. */
export async function deliverTicketsToTelegram(token: string, chatId: number) {
  const db = adminDb()
  const { data: o } = await db.from('ticket_orders').select('*').eq('token', token).maybeSingle()
  if (!o || !['paid', 'authorized', 'reserved'].includes(o.status)) {
    await sendTelegram(chatId, 'Билет не найден или ещё не оплачен. Откройте ссылку на билет из письма или со страницы оплаты ещё раз.')
    return
  }
  await db.from('ticket_orders').update({ telegram_chat_id: chatId }).eq('id', o.id)
  const e = await loadTicketEvent(db, o.event_id)
  const { data: tickets } = await db.from('tickets').select('code, type_name').eq('order_id', o.id).order('created_at')
  if (!e) return
  const link = orderUrl(o.token)
  const head =
    `🎟 ${e.title}\n📅 ${formatEventWhen(e)}\n📍 ${eventPlace(e) || ''}\n` +
    (o.status === 'authorized' ? `\n⏳ Деньги заморожены: спишем, когда наберётся ${e.min_guests} гостей. Если не наберётся — заморозка снимется сама.\n` : '') +
    (o.cash_due_cents && !o.cash_paid_at ? `\n💶 На кассе наличными: ${euros(o.cash_due_cents)}\n` : '') +
    `\nПокажите QR на входе. За день до начала пришлю напоминание.`
  await sendTelegram(chatId, head, { inline_keyboard: [[{ text: '🎟 Открыть билет', url: link }]] })
  for (const t of tickets || []) {
    await telegramApi('sendPhoto', {
      chat_id: chatId,
      photo: `${ticketsOrigin()}/api/tickets/qr/${t.code}?t=${encodeURIComponent(o.token)}`,
      caption: `${t.type_name} · ${t.code}`,
    }).catch(() => null)
  }
}

/** Напоминание в Telegram за сутки (вызывает ежедневный cron). */
export async function sendReminders() {
  if (!telegramConfigured()) return 0
  const db = adminDb()
  const now = Date.now()
  const { data: events } = await db
    .from('events')
    .select('id')
    .eq('tickets_enabled', true)
    .neq('event_status', 'cancelled')
    .gte('starts_at', new Date(now).toISOString())
    .lte('starts_at', new Date(now + 36 * 3600_000).toISOString())
  let sent = 0
  for (const ev of events || []) {
    const e = await loadTicketEvent(db, ev.id)
    if (!e) continue
    const { data: orders } = await db
      .from('ticket_orders')
      .select('id, token, telegram_chat_id')
      .eq('event_id', ev.id)
      .in('status', ['paid', 'reserved'])
      .not('telegram_chat_id', 'is', null)
      .is('reminded_at', null)
    for (const o of orders || []) {
      const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([e.venue_name, e.address, e.city].filter(Boolean).join(', '))
      await sendTelegram(o.telegram_chat_id, `⏰ Скоро: ${e.title}\n📅 ${formatEventWhen(e)}\n📍 ${eventPlace(e) || ''}\n\nБилет с QR — по кнопке ниже.`, {
        inline_keyboard: [[{ text: '🎟 Билет', url: orderUrl(o.token) }, { text: '🗺 Как добраться', url: maps }]],
      }).catch(() => null)
      await db.from('ticket_orders').update({ reminded_at: new Date().toISOString() }).eq('id', o.id)
      sent++
    }
  }
  return sent
}

/** Ежедневные задачи билетов: решения по порогу и напоминания. */
export async function runTicketsDaily() {
  const db = adminDb()
  const { data } = await db
    .from('events')
    .select('id')
    .eq('tickets_enabled', true)
    .eq('tickets_status', 'on_sale')
    .not('min_guests', 'is', null)
    .lte('decision_at', new Date().toISOString())
  const decisions = []
  for (const e of data || []) decisions.push(await decideEvent(db, e.id))
  // Страховка: если Stripe не прислал «сессия истекла», освобождаем зависшие брони
  const { data: stale } = await db
    .from('ticket_orders')
    .select('id')
    .eq('status', 'pending')
    .lt('created_at', new Date(Date.now() - 3 * 3600_000).toISOString())
    .limit(200)
  for (const o of stale || []) await db.rpc('tickets_release', { p_order: o.id, p_new_status: 'expired' })
  const reminders = await sendReminders()
  return { decisions: decisions.length, released: stale?.length || 0, reminders }
}

export { invoiceLabel }
