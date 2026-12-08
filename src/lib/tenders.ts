// «Быстрый тендер»: общие типы, подписи и правила для страниц /tenders.

// Минимальная ставка = 65% от бюджета клиента (та же формула стоит в базе)
export const TENDER_MIN_SHARE = 0.65
export const TENDER_MIN_BUDGET = 100
export const TENDER_COMMISSION_PERCENT = 10
// Сколько тендеров клиент может держать открытыми одновременно (то же правило в базе)
export const MAX_OPEN_TENDERS = 5

export function minPriceFor(budget: number) {
  return Math.ceil(budget * TENDER_MIN_SHARE)
}

// Подсказки для поля «Город / место»
export const TENDER_LOCATIONS = [
  'Madrid',
  'Barcelona',
  'Valencia',
  'Alicante',
  'Torrevieja',
  'Benidorm',
  'Málaga',
  'Marbella',
  'Sevilla',
  'Murcia',
  'Palma de Mallorca',
  'Elche',
  'Orihuela Costa',
  'Altea',
  'Calpe',
]

export type TenderStatus = 'open' | 'selected' | 'closed' | 'cancelled'
export type BidStatus = 'submitted' | 'won' | 'rejected'

export interface Tender {
  id: string
  client_id: string
  category: string
  event_date: string
  location: string
  description: string
  budget: number
  min_price_threshold: number
  status: TenderStatus
  selected_bid_id: string | null
  request_id: string | null
  expires_at: string
  selected_at: string | null
  created_at: string
  // Закрытый проект: видят только участники AZUKITA PRO (поле появляется после supabase/top-pro-club.sql)
  pro_only?: boolean
}

export interface TenderBid {
  id: string
  tender_id: string
  specialist_id: string
  price: number
  pitch: string
  status: BidStatus
  created_at: string
  updated_at: string
}

// Предложение глазами клиента: без имени, пока не выбрано
export interface TenderOffer {
  id: string
  offer_no: number
  price: number
  pitch: string
  status: BidStatus
  created_at: string
  updated_at: string
  specialist_id: string | null
}

// Срок вышел, но база ещё не перевела тендер в «closed»
export function effectiveStatus(t: Pick<Tender, 'status' | 'expires_at'>): TenderStatus {
  if (t.status === 'open' && new Date(t.expires_at).getTime() <= Date.now()) return 'closed'
  return t.status
}

export const TENDER_STATUS_LABELS: Record<TenderStatus, string> = {
  open: 'Идёт приём предложений',
  selected: 'Исполнитель выбран',
  closed: 'Срок истёк',
  cancelled: 'Отменён',
}

export const TENDER_STATUS_STYLES: Record<TenderStatus, string> = {
  open: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  selected: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  closed: 'bg-zinc-800/60 text-zinc-400 border-zinc-700',
  cancelled: 'bg-zinc-800/60 text-zinc-500 border-zinc-700',
}

export function formatEuro(value: number) {
  return `${Number(value).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} €`
}

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']

// '2026-05-15' → '15 мая 2026'
export function formatEventDate(d: string) {
  const [y, m, day] = d.split('-').map(Number)
  if (!y || !m || !day) return d
  return `${day} ${MONTHS_GEN[m - 1]} ${y}`
}

// Сколько осталось до закрытия: «2 дн.», «5 ч.», «меньше часа»
export function timeLeft(expiresAt: string) {
  const ms = new Date(expiresAt).getTime() - Date.now()
  if (ms <= 0) return 'срок истёк'
  const hours = Math.floor(ms / 3600000)
  if (hours >= 24) return `ещё ${Math.floor(hours / 24)} дн.`
  if (hours >= 1) return `ещё ${hours} ч.`
  return 'меньше часа'
}

export function todayIso() {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

// Понятный текст ошибки из базы
export function tenderError(e: { message?: string } | null | undefined) {
  const m = e?.message || 'Неизвестная ошибка'
  if (m.includes('does not exist') || m.includes('schema cache') || m.includes('Could not find the function'))
    return 'Раздел ещё не включён: нужно выполнить скрипт supabase/quick-tenders.sql в Supabase.'
  if (m.includes('Failed to fetch')) return 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'
  return m
}

export type TenderEvent = 'new_tender' | 'new_bid' | 'selected'

// Уведомление в Telegram (без личных данных)
export function notifyTender(tenderId: string, event: TenderEvent) {
  fetch('/api/telegram/notify-tender', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenderId, event }),
    keepalive: true,
  }).catch(() => {})
}

// Сколько часов Топ и PRO видят новый тендер раньше остальных (то же правило в базе)
export const TOP_EARLY_HOURS = 24

// Сколько часов раннего доступа осталось (0 — тендер уже виден всем)
export function earlyHoursLeft(createdAt: string) {
  return Math.max(0, Math.ceil(TOP_EARLY_HOURS - (Date.now() - new Date(createdAt).getTime()) / 3_600_000))
}
