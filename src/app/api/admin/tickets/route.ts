import { connection, type NextRequest } from 'next/server'
import { revalidateTag } from 'next/cache'
import { adminDb, requireAdmin } from '@/lib/server/events/auth'
import { cleanPatch } from '@/lib/server/events/cleanPatch'
import { plain } from '@/lib/server/events/text'
import { zonedToUtcIso } from '@/lib/events'
import { CASH_EVENT_COLUMNS, TICKET_EVENT_COLUMNS, invoiceLabel, splitVat } from '@/lib/tickets'
import { TicketError, cancelTicketEvent, decideEvent, holdTooEarly, markCashPaid, refundOrder } from '@/lib/server/tickets'

// Админка «Билеты»: свои мероприятия, типы билетов, гости, возвраты, сканер.
// Каждая операция заново проверяет администратора и работает секретным ключом.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BASE =
  'id, slug, title, summary_ru, category, province, city, venue_name, address, starts_at, ends_at, time_unknown, is_free, price_min, price_max, price_text, image_url, organizer_name, moderation_status, event_status, tg_message_id, '
const COLS = BASE + TICKET_EVENT_COLUMNS
const COLS_CASH = COLS + ', ' + CASH_EVENT_COLUMNS
const ORDER_COLS =
  'id, token, status, items, quantity, guests, amount_cents, base_cents, vat_cents, vat_rate, buyer_name, email, phone, company_name, company_nif, company_address, invoice_series, invoice_year, invoice_number, invoice_issued_at, rect_year, rect_number, rect_issued_at, paid_at, created_at, telegram_chat_id'
const ORDER_COLS_CASH =
  ORDER_COLS + ', pay_mode, online_cents, cash_due_cents, cash_paid_at, cash_invoice_series, cash_invoice_year, cash_invoice_number, cash_invoice_issued_at'

// До запуска supabase/tickets-cash.sql читаем без колонок оплаты на кассе
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = { data: any; error: unknown }
async function withFallback(full: () => PromiseLike<Loose>, base: () => PromiseLike<Loose>): Promise<Loose> {
  const r = await full()
  return r.error ? base() : r
}
const fail = (msg: string, status = 400) => Response.json({ error: msg }, { status })

function csvCell(v: unknown) {
  const s = v == null ? '' : String(v)
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET(request: NextRequest) {
  await connection()
  const auth = await requireAdmin()
  if (auth instanceof Response) return auth
  const db = adminDb()
  const sp = request.nextUrl.searchParams
  const id = sp.get('event') || ''

  if (!id) {
    const list = (cols: string) =>
      db.from('events').select(cols).or('organized_by_azukita.eq.true,tickets_enabled.eq.true').order('starts_at', { ascending: false }).limit(100)
    const { data, error } = await withFallback(() => list(COLS_CASH), () => list(COLS))
    if (error) return fail('sql_missing', 500)
    return Response.json({ events: data })
  }
  if (!UUID.test(id)) return fail('bad_request')

  const [{ data: e }, { data: types }, { data: orders }, { data: tickets }] = await Promise.all([
    withFallback(() => db.from('events').select(COLS_CASH).eq('id', id).maybeSingle(), () => db.from('events').select(COLS).eq('id', id).maybeSingle()),
    db.from('ticket_types').select('*').eq('event_id', id).order('sort').order('price_cents'),
    withFallback(
      () => db.from('ticket_orders').select(ORDER_COLS_CASH).eq('event_id', id).neq('status', 'expired').order('created_at', { ascending: false }),
      () => db.from('ticket_orders').select(ORDER_COLS).eq('event_id', id).neq('status', 'expired').order('created_at', { ascending: false })
    ),
    db.from('tickets').select('order_id, code, type_name, seats, checked_in_at').eq('event_id', id),
  ])
  if (!e) return fail('Мероприятие не найдено', 404)

  const csv = sp.get('csv')
  if (csv === 'orders' || csv === 'invoices') {
    const rows: unknown[][] = []
    if (csv === 'orders') {
      rows.push(['Статус', 'Оплата', 'Имя', 'Email', 'Телефон', 'Билеты', 'Гостей', 'Сумма €', 'Онлайн €', 'На кассе €', 'Касса оплачена', 'Коды', 'Пришли', 'Дата'])
      for (const o of orders || []) {
        const ts = (tickets || []).filter((t) => t.order_id === o.id)
        const online = o.online_cents ?? o.amount_cents
        rows.push([o.status, o.pay_mode === 'cash' ? 'наличные' : 'карта', o.buyer_name, o.email, o.phone, (o.items as { name: string; qty: number }[]).map((i) => `${i.name} × ${i.qty}`).join(', '), o.guests, (o.amount_cents / 100).toFixed(2), (online / 100).toFixed(2), ((o.cash_due_cents || 0) / 100).toFixed(2), o.cash_paid_at ? 'да' : o.cash_due_cents ? 'нет' : '', ts.map((t) => t.code).join(' '), ts.filter((t) => t.checked_in_at).length, o.created_at?.slice(0, 16).replace('T', ' ')])
      }
    } else {
      // Для gestor: все выданные фактуры и rectificativas
      rows.push(['Номер', 'Тип', 'Оплата', 'Дата', 'Клиент', 'NIF клиента', 'База €', 'IVA %', 'IVA €', 'Итого €', 'Исправляет'])
      const line = (num: string, kind: string, pay: string, date: string | null, o: Record<string, unknown>, cents: number, ref = '') => {
        const { base, vat } = splitVat(Math.abs(cents), Number(o.vat_rate))
        const sign = cents < 0 ? -1 : 1
        rows.push([num, kind, pay, (date || '').slice(0, 10), o.company_name || '', o.company_nif || '', ((sign * base) / 100).toFixed(2), o.vat_rate, ((sign * vat) / 100).toFixed(2), (cents / 100).toFixed(2), ref])
      }
      for (const o of orders || []) {
        const full = o.company_nif ? 'completa' : 'simplificada'
        const online = o.online_cents ?? o.amount_cents
        const num = invoiceLabel(o.invoice_series, o.invoice_year, o.invoice_number)
        if (num) {
          line(num, full, 'карта', o.invoice_issued_at || o.paid_at, o, online)
          const r = invoiceLabel('R', o.rect_year, o.rect_number)
          if (r) line(r, 'rectificativa', 'карта', o.rect_issued_at, o, -online, num)
        }
        const cnum = invoiceLabel(o.cash_invoice_series, o.cash_invoice_year, o.cash_invoice_number)
        if (cnum) line(cnum, full, 'наличные', o.cash_invoice_issued_at, o, o.cash_due_cents)
      }
    }
    const body = '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\n')
    return new Response(body, {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${(e as unknown as { slug: string }).slug}-${csv}.csv"`, 'Cache-Control': 'no-store' },
    })
  }

  return Response.json({ event: e, types, orders, tickets })
}

/** Поля билетов из формы админки. */
function ticketPatch(raw: Record<string, unknown>) {
  const p: Record<string, unknown> = {}
  if ('organized_by_azukita' in raw) p.organized_by_azukita = raw.organized_by_azukita === true
  if ('tickets_enabled' in raw) p.tickets_enabled = raw.tickets_enabled === true
  if ('partner_name' in raw) p.partner_name = plain(raw.partner_name, 120)
  if ('vat_rate' in raw) {
    if (![10, 21].includes(Number(raw.vat_rate))) throw new TicketError('IVA: 10 или 21%')
    p.vat_rate = Number(raw.vat_rate)
  }
  if ('min_guests' in raw) {
    if (raw.min_guests === null || raw.min_guests === '') p.min_guests = null
    else {
      const n = Number(raw.min_guests)
      if (!Number.isInteger(n) || n < 2 || n > 5000) throw new TicketError('Порог гостей: от 2 до 5000')
      p.min_guests = n
    }
  }
  for (const k of ['decision_at', 'sales_open_at', 'sales_close_at'] as const) {
    if (!(k in raw)) continue
    const v = String(raw[k] || '')
    if (!v) p[k] = null
    else {
      const [d, t] = v.split('T')
      const iso = zonedToUtcIso(d, (t || '00:00').slice(0, 5))
      if (!iso) throw new TicketError('Некорректная дата')
      p[k] = iso
    }
  }
  if ('cash_enabled' in raw) p.cash_enabled = raw.cash_enabled === true
  if ('cash_deposit' in raw) {
    const d = Math.round(Number(raw.cash_deposit || 0) * 100)
    if (!(d >= 0 && d <= 5000)) throw new TicketError('Депозит: от 0 до 50 €')
    p.cash_deposit_cents = d
  }
  if ('includes_text' in raw) p.includes_text = typeof raw.includes_text === 'string' ? raw.includes_text.replace(/<[^>]*>/g, '').trim().slice(0, 600) || null : null
  if ('refund_policy' in raw) p.refund_policy = typeof raw.refund_policy === 'string' ? raw.refund_policy.replace(/<[^>]*>/g, '').trim().slice(0, 400) || null : null
  return p
}

async function syncCapacity(db: ReturnType<typeof adminDb>, eventId: string) {
  const { data } = await db.from('ticket_types').select('capacity, seats, active, price_cents').eq('event_id', eventId)
  const active = (data || []).filter((t) => t.active)
  const cap = active.reduce((s, t) => s + t.capacity * t.seats, 0)
  // Цена на карточке афиши — из типов билетов
  const prices = active.map((t) => t.price_cents / 100)
  await db
    .from('events')
    .update({ tickets_capacity: cap, ...(prices.length ? { is_free: prices.every((x) => x === 0), price_min: Math.min(...prices), price_max: Math.max(...prices) } : {}) })
    .eq('id', eventId)
}

export async function POST(request: NextRequest) {
  await connection()
  const auth = await requireAdmin()
  if (auth instanceof Response) return auth
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body || typeof body.action !== 'string') return fail('bad_request')
  const db = adminDb()
  const id = typeof body.id === 'string' && UUID.test(body.id) ? body.id : null

  try {
    switch (body.action) {
      case 'save_event': {
        const raw = (body.patch || {}) as Record<string, unknown>
        const { patch, error } = cleanPatch(raw)
        if (error) return fail(error)
        const tp = ticketPatch(raw)
        const row = { ...patch, ...tp, admin_edited: true }
        // Заморозка на карте живёт 7 дней: решение по порогу не дальше 6,5 дня от открытия продаж
        const min = 'min_guests' in tp ? tp.min_guests : undefined
        if (min) {
          if (!tp.decision_at) return fail('Для порога укажите дату решения')
          const start = (patch.starts_at as string) || null
          if (start && new Date(tp.decision_at as string) >= new Date(start)) return fail('Решение по порогу должно быть раньше начала')
          const open = tp.sales_open_at ? new Date(tp.sales_open_at as string).getTime() : Date.now()
          if (holdTooEarly({ min_guests: min as number, decision_at: tp.decision_at as string, tickets_status: 'on_sale' }, open))
            return fail('С порогом продажи должны открываться не раньше чем за 6 дней до решения. Поставьте дату открытия продаж ближе к решению.')
        }
        // До запуска supabase/tickets-cash.sql колонок оплаты на кассе нет
        const noCash = { ...row } as Record<string, unknown>
        delete noCash.cash_enabled
        delete noCash.cash_deposit_cents
        const cashMissing = (m: string) => /cash_/.test(m)
        if (id) {
          let { error: err } = await db.from('events').update(row).eq('id', id)
          if (err && cashMissing(err.message)) {
            if (tp.cash_enabled) return fail('Чтобы включить оплату на кассе, запустите supabase/tickets-cash.sql в Supabase.')
            ;({ error: err } = await db.from('events').update(noCash).eq('id', id))
          }
          if (err) return fail(err.message, 500)
          revalidateTag('events', 'max')
          return Response.json({ ok: true, id })
        }
        if (!raw.title || !raw.start_date) return fail('Нужны название и дата')
        const insert = (r: Record<string, unknown>) =>
          db
            .from('events')
            .insert({ category: 'parties', ...r, origin: 'admin', moderation_status: 'pending', submitted_by: auth.userId, organizer_name: patch.organizer_name || 'AZUKITA PRO' })
            .select('id')
            .single()
        let { data, error: err } = await insert(row)
        if (err && cashMissing(err.message)) {
          if (tp.cash_enabled) return fail('Чтобы включить оплату на кассе, запустите supabase/tickets-cash.sql в Supabase.')
          ;({ data, error: err } = await insert(noCash))
        }
        if (err || !data) return fail(err?.message || 'Ошибка', 500)
        return Response.json({ ok: true, id: data.id })
      }
      case 'save_types': {
        if (!id || !Array.isArray(body.types)) return fail('bad_request')
        const { data: existing } = await db.from('ticket_types').select('id, taken').eq('event_id', id)
        const known = new Map((existing || []).map((t) => [t.id, t.taken as number]))
        const keep = new Set<string>()
        let sort = 0
        for (const t of body.types as Record<string, unknown>[]) {
          const name = plain(t.name, 60)
          const price = Math.round(Number(t.price) * 100)
          const capacity = Number(t.capacity)
          const seats = Number(t.seats || 1)
          if (!name || !(price === 0 || (price >= 100 && price <= 100000))) throw new TicketError('У каждого билета нужны название и цена: 0 € (бесплатно) или от 1 до 1000 €')
          if (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000) throw new TicketError('Количество билетов: от 1 до 10000')
          if (!Number.isInteger(seats) || seats < 1 || seats > 20) throw new TicketError('Мест в билете: от 1 до 20')
          const row = { name, description: plain(t.description, 200), price_cents: price, capacity, seats, sort: sort++, active: t.active !== false, event_id: id }
          const tid = typeof t.id === 'string' && known.has(t.id) ? t.id : null
          if (tid) {
            const taken = known.get(tid) || 0
            if (capacity < taken) throw new TicketError(`«${name}»: уже продано ${taken}, меньше нельзя`)
            const { error } = await db.from('ticket_types').update(row).eq('id', tid)
            if (error) throw error
            keep.add(tid)
          } else {
            const { error } = await db.from('ticket_types').insert(row)
            if (error) throw error
          }
        }
        // Удалённые из списка: без продаж — удаляем, с продажами — только скрываем
        for (const [tid, taken] of known) {
          if (keep.has(tid)) continue
          if (taken > 0) await db.from('ticket_types').update({ active: false }).eq('id', tid)
          else await db.from('ticket_types').delete().eq('id', tid)
        }
        await syncCapacity(db, id)
        revalidateTag('events', 'max')
        return Response.json({ ok: true })
      }
      case 'decide_now': {
        if (!id) return fail('bad_request')
        const r = await decideEvent(db, id, true)
        return Response.json({ ok: true, ...r })
      }
      case 'cancel_event': {
        if (!id) return fail('bad_request')
        const r = await cancelTicketEvent(db, id)
        return Response.json({ ok: true, ...r })
      }
      case 'refund_order': {
        const oid = typeof body.order === 'string' && UUID.test(body.order) ? body.order : null
        if (!oid) return fail('bad_request')
        await refundOrder(db, oid)
        return Response.json({ ok: true })
      }
      case 'cash_paid': {
        const oid = typeof body.order === 'string' && UUID.test(body.order) ? body.order : null
        if (!oid) return fail('bad_request')
        const r = await markCashPaid(db, oid, auth.userId)
        return Response.json({ ok: true, ...r })
      }
      case 'checkin': {
        const code = String(body.code || '').toUpperCase().replace(/\s/g, '')
        if (!id || !/^AZK-[A-Z0-9]{8}$/.test(code)) return Response.json({ ok: false, reason: 'not_found' })
        const { data, error } = await db.rpc('tickets_checkin', { p_code: code, p_event: id, p_by: auth.userId })
        if (error) return fail(error.message, 500)
        return Response.json(data)
      }
      default:
        return fail('bad_request')
    }
  } catch (e) {
    if (e instanceof TicketError) return fail(e.message)
    console.error('admin tickets', e instanceof Error ? e.message.slice(0, 120) : 'error')
    return fail(e instanceof Error ? e.message.slice(0, 200) : 'Ошибка', 500)
  }
}
