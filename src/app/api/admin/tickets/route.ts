import { connection, type NextRequest } from 'next/server'
import { revalidateTag } from 'next/cache'
import { adminDb, requireAdmin } from '@/lib/server/events/auth'
import { cleanPatch } from '@/lib/server/events/cleanPatch'
import { plain } from '@/lib/server/events/text'
import { zonedToUtcIso } from '@/lib/events'
import { TICKET_EVENT_COLUMNS, invoiceLabel } from '@/lib/tickets'
import { TicketError, cancelTicketEvent, decideEvent, holdTooEarly, refundOrder } from '@/lib/server/tickets'

// Админка «Билеты»: свои мероприятия, типы билетов, гости, возвраты, сканер.
// Каждая операция заново проверяет администратора и работает секретным ключом.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BASE =
  'id, slug, title, summary_ru, category, province, city, venue_name, address, starts_at, ends_at, time_unknown, is_free, price_min, price_max, price_text, image_url, organizer_name, moderation_status, event_status, tg_message_id, '
const COLS = BASE + TICKET_EVENT_COLUMNS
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
    const { data, error } = await db
      .from('events')
      .select(COLS)
      .or('organized_by_azukita.eq.true,tickets_enabled.eq.true')
      .order('starts_at', { ascending: false })
      .limit(100)
    if (error) return fail('sql_missing', 500)
    return Response.json({ events: data })
  }
  if (!UUID.test(id)) return fail('bad_request')

  const [{ data: e }, { data: types }, { data: orders }, { data: tickets }] = await Promise.all([
    db.from('events').select(COLS).eq('id', id).maybeSingle(),
    db.from('ticket_types').select('*').eq('event_id', id).order('sort').order('price_cents'),
    db.from('ticket_orders').select('id, token, status, items, quantity, guests, amount_cents, base_cents, vat_cents, vat_rate, buyer_name, email, phone, company_name, company_nif, company_address, invoice_series, invoice_year, invoice_number, invoice_issued_at, rect_year, rect_number, rect_issued_at, paid_at, created_at, telegram_chat_id').eq('event_id', id).neq('status', 'expired').order('created_at', { ascending: false }),
    db.from('tickets').select('order_id, code, type_name, seats, checked_in_at').eq('event_id', id),
  ])
  if (!e) return fail('Мероприятие не найдено', 404)

  const csv = sp.get('csv')
  if (csv === 'orders' || csv === 'invoices') {
    const rows: unknown[][] = []
    if (csv === 'orders') {
      rows.push(['Статус', 'Имя', 'Email', 'Телефон', 'Билеты', 'Гостей', 'Сумма €', 'Коды', 'Пришли', 'Дата'])
      for (const o of orders || []) {
        const ts = (tickets || []).filter((t) => t.order_id === o.id)
        rows.push([o.status, o.buyer_name, o.email, o.phone, (o.items as { name: string; qty: number }[]).map((i) => `${i.name} × ${i.qty}`).join(', '), o.guests, (o.amount_cents / 100).toFixed(2), ts.map((t) => t.code).join(' '), ts.filter((t) => t.checked_in_at).length, o.created_at?.slice(0, 16).replace('T', ' ')])
      }
    } else {
      // Для gestor: все выданные фактуры и rectificativas
      rows.push(['Номер', 'Тип', 'Дата', 'Клиент', 'NIF клиента', 'База €', 'IVA %', 'IVA €', 'Итого €', 'Исправляет'])
      for (const o of orders || []) {
        const num = invoiceLabel(o.invoice_series, o.invoice_year, o.invoice_number)
        if (!num) continue
        const d = (o.invoice_issued_at || o.paid_at || '').slice(0, 10)
        rows.push([num, o.company_nif ? 'completa' : 'simplificada', d, o.company_name || '', o.company_nif || '', (o.base_cents / 100).toFixed(2), o.vat_rate, (o.vat_cents / 100).toFixed(2), (o.amount_cents / 100).toFixed(2), ''])
        const r = invoiceLabel('R', o.rect_year, o.rect_number)
        if (r) rows.push([r, 'rectificativa', (o.rect_issued_at || '').slice(0, 10), o.company_name || '', o.company_nif || '', (-o.base_cents / 100).toFixed(2), o.vat_rate, (-o.vat_cents / 100).toFixed(2), (-o.amount_cents / 100).toFixed(2), num])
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
    .update({ tickets_capacity: cap, ...(prices.length ? { is_free: false, price_min: Math.min(...prices), price_max: Math.max(...prices) } : {}) })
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
        if (id) {
          const { error: err } = await db.from('events').update(row).eq('id', id)
          if (err) return fail(err.message, 500)
          revalidateTag('events', 'max')
          return Response.json({ ok: true, id })
        }
        if (!raw.title || !raw.start_date) return fail('Нужны название и дата')
        const { data, error: err } = await db
          .from('events')
          .insert({ category: 'parties', ...row, origin: 'admin', moderation_status: 'pending', submitted_by: auth.userId, organizer_name: patch.organizer_name || 'AZUKITA PRO' })
          .select('id')
          .single()
        if (err) return fail(err.message, 500)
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
          if (!name || !(price >= 100 && price <= 100000)) throw new TicketError('У каждого билета нужны название и цена от 1 до 1000 €')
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
