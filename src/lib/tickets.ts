// AZUKITA Tickets: общие типы и расчёты (сервер и браузер).

export const TICKETS_PURPOSE = 'azukita_tickets'
export const MAX_TICKETS_PER_ORDER = 10
/** Бесплатная регистрация: не больше мест на одного человека */
export const MAX_FREE_PER_ORDER = 4

export const TICKET_EVENT_COLUMNS =
  'organized_by_azukita, partner_name, tickets_enabled, vat_rate, min_guests, decision_at, sales_open_at, sales_close_at, includes_text, refund_policy, tickets_status, tickets_sold, tickets_capacity'

/** Оплата на кассе (supabase/tickets-cash.sql). Отдельно, чтобы афиша работала и до запуска SQL. */
export const CASH_EVENT_COLUMNS = 'cash_enabled, cash_deposit_cents'

export interface CashOptions {
  cash_enabled: boolean
  cash_deposit_cents: number
}

export type PayMode = 'card' | 'cash'

/** Депозит за заказ при оплате на кассе: за каждого гостя, но не больше цены. */
export function cashDeposit(amountCents: number, guests: number, depositPerGuest: number) {
  return Math.min(amountCents, Math.max(0, depositPerGuest) * guests)
}

export interface TicketEventFields {
  organized_by_azukita: boolean
  partner_name: string | null
  tickets_enabled: boolean
  vat_rate: 10 | 21
  min_guests: number | null
  decision_at: string | null
  sales_open_at: string | null
  sales_close_at: string | null
  includes_text: string | null
  refund_policy: string | null
  tickets_status: 'on_sale' | 'confirmed' | 'failed' | 'cancelled'
  tickets_sold: number
  tickets_capacity: number
}

export interface TicketType {
  id: string
  event_id: string
  name: string
  description: string | null
  price_cents: number
  capacity: number
  taken: number
  seats: number
  sort: number
  active: boolean
}

export interface OrderItem {
  type_id: string
  name: string
  qty: number
  price_cents: number
  seats: number
}

export const DEFAULT_REFUND_POLICY =
  'Если мероприятие отменим мы, вернём 100% стоимости. Вернуть билет по своей причине можно не позднее чем за 72 часа до начала.'

export const SELLER_NOTE = 'Продавец: AZUKITA PRO. Цена окончательная, IVA включён.'

/** Сумма с IVA → база и налог (центы). */
export function splitVat(totalCents: number, rate: number) {
  const base = Math.round((totalCents * 100) / (100 + rate))
  return { base, vat: totalCents - base }
}

/** Цена билета для гостя: 0 — «Бесплатно». */
export function priceText(cents: number) {
  return cents === 0 ? 'Бесплатно' : euros(cents)
}

export function euros(cents: number) {
  return (cents / 100).toLocaleString('ru-RU', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' €'
}

export function eurosExact(cents: number) {
  return (cents / 100).toFixed(2).replace('.', ',') + ' €'
}

/** Продажи открыты прямо сейчас? */
export function salesState(e: Pick<TicketEventFields, 'tickets_enabled' | 'tickets_status' | 'sales_open_at' | 'sales_close_at'> & { starts_at: string; event_status?: string }, now: number) {
  if (!e.tickets_enabled) return 'off' as const
  if (e.event_status === 'cancelled' || e.tickets_status === 'cancelled') return 'cancelled' as const
  if (e.tickets_status === 'failed') return 'failed' as const
  if (e.sales_open_at && now < new Date(e.sales_open_at).getTime()) return 'soon' as const
  const close = e.sales_close_at ? new Date(e.sales_close_at).getTime() : new Date(e.starts_at).getTime()
  if (now >= close) return 'closed' as const
  return 'open' as const
}

/** Сколько мест осталось у мероприятия (по типам билетов, в гостях). */
export function seatsLeft(e: Pick<TicketEventFields, 'tickets_sold' | 'tickets_capacity'>) {
  return Math.max(0, e.tickets_capacity - e.tickets_sold)
}

export const TICKET_STATUS_TEXT: Record<string, string> = {
  pending: 'Ждём оплату',
  authorized: 'Оплата заморожена до набора гостей',
  paid: 'Оплачено',
  reserved: 'Забронировано, оплата на кассе',
  expired: 'Оплата не прошла',
  cancelled: 'Мероприятие не набрало гостей, деньги разморожены',
  refunded: 'Деньги возвращены',
}

export function invoiceLabel(series: string | null, year: number | null, n: number | null) {
  if (!series || !year || !n) return null
  return `${series}-${year}-${String(n).padStart(5, '0')}`
}

/** Ссылка «Добавить в Google Календарь». */
export function googleCalendarUrl(title: string, startIso: string, endIso: string | null, place: string, details: string) {
  const f = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const end = endIso || new Date(new Date(startIso).getTime() + 3 * 3600_000).toISOString()
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${f(startIso)}/${f(end)}`, location: place, details })
  return 'https://calendar.google.com/calendar/render?' + p.toString()
}
