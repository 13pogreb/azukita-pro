import { TICKET_EVENT_COLUMNS, type TicketEventFields } from '@/lib/tickets'
// «Давай сходим?» — общие справочники и форматирование афиши (работают и в браузере, и на сервере).

export const EVENTS_TITLE = 'Давай сходим?'
export const EVENTS_TZ = 'Europe/Madrid'
export const EVENTS_PAGE_SIZE = 12
// Публичная ссылка на Telegram-афишу (кнопка «Подписаться»)
export const EVENTS_TELEGRAM_URL = 'https://t.me/azukita_events'

export type EventCategory =
  | 'concerts'
  | 'festivals'
  | 'parties'
  | 'theatre'
  | 'standup'
  | 'kids'
  | 'exhibitions'
  | 'fairs'
  | 'sport'
  | 'quiz'
  | 'workshops'
  | 'food'
  | 'networking'
  | 'free_city'
  | 'other'

export const EVENT_CATEGORIES: { value: EventCategory; label: string; emoji: string; tag: string }[] = [
  { value: 'concerts', label: 'Концерты', emoji: '🎵', tag: 'концерт' },
  { value: 'festivals', label: 'Фестивали', emoji: '🎪', tag: 'фестиваль' },
  { value: 'parties', label: 'Вечеринки', emoji: '🪩', tag: 'вечеринка' },
  { value: 'theatre', label: 'Театр и шоу', emoji: '🎭', tag: 'театр' },
  { value: 'standup', label: 'Stand-up', emoji: '🎤', tag: 'стендап' },
  { value: 'kids', label: 'Детские мероприятия', emoji: '🧸', tag: 'детям' },
  { value: 'exhibitions', label: 'Выставки', emoji: '🖼', tag: 'выставка' },
  { value: 'fairs', label: 'Ярмарки', emoji: '🛍', tag: 'ярмарка' },
  { value: 'sport', label: 'Спорт', emoji: '⚽', tag: 'спорт' },
  { value: 'quiz', label: 'Квизы и игры', emoji: '🧩', tag: 'квиз' },
  { value: 'workshops', label: 'Мастер-классы', emoji: '🎨', tag: 'мастеркласс' },
  { value: 'food', label: 'Гастрономия', emoji: '🍷', tag: 'гастро' },
  { value: 'networking', label: 'Нетворкинг', emoji: '🤝', tag: 'нетворкинг' },
  { value: 'free_city', label: 'Бесплатные городские', emoji: '🏛', tag: 'бесплатно' },
  { value: 'other', label: 'Другие события', emoji: '✨', tag: 'афиша' },
]
export const CATEGORY_VALUES = EVENT_CATEGORIES.map((c) => c.value)

// Фирменные цвета обложек по категориям (для событий без своей афиши): [фон 1, фон 2, акцент]
export const CATEGORY_COVERS: Record<EventCategory, [string, string, string]> = {
  concerts: ['#3b0764', '#0a0a0a', '#c084fc'],
  festivals: ['#7c2d12', '#0a0a0a', '#fb923c'],
  parties: ['#831843', '#0a0a0a', '#f472b6'],
  theatre: ['#7f1d1d', '#0a0a0a', '#f87171'],
  standup: ['#713f12', '#0a0a0a', '#facc15'],
  kids: ['#065f46', '#0a0a0a', '#6ee7b7'],
  exhibitions: ['#1e3a8a', '#0a0a0a', '#93c5fd'],
  fairs: ['#78350f', '#0a0a0a', '#fbbf24'],
  sport: ['#14532d', '#0a0a0a', '#4ade80'],
  quiz: ['#312e81', '#0a0a0a', '#a5b4fc'],
  workshops: ['#134e4a', '#0a0a0a', '#5eead4'],
  food: ['#7c2d12', '#0a0a0a', '#fdba74'],
  networking: ['#0c4a6e', '#0a0a0a', '#7dd3fc'],
  free_city: ['#3f3f46', '#0a0a0a', '#fcd34d'],
  other: ['#3b2f12', '#0a0a0a', '#f59e0b'],
}
export const categoryCover = (v: string | null | undefined) => CATEGORY_COVERS[(isEventCategory(v) ? v : 'other') as EventCategory]
export const isEventCategory = (v: unknown): v is EventCategory =>
  typeof v === 'string' && (CATEGORY_VALUES as string[]).includes(v)
export const categoryInfo = (v: string | null | undefined) =>
  EVENT_CATEGORIES.find((c) => c.value === v) || EVENT_CATEGORIES[EVENT_CATEGORIES.length - 1]

// Стартовые города. Город хранится по-испански (как в источниках), показывается по-русски.
export const EVENT_CITIES: { name: string; ru: string; province: string }[] = [
  { name: 'Torrevieja', ru: 'Торревьеха', province: 'Alicante' },
  { name: 'Alicante', ru: 'Аликанте', province: 'Alicante' },
  { name: 'Benidorm', ru: 'Бенидорм', province: 'Alicante' },
  { name: 'Elche', ru: 'Эльче', province: 'Alicante' },
  { name: 'Orihuela', ru: 'Ориуэла', province: 'Alicante' },
  { name: 'Altea', ru: 'Алтея', province: 'Alicante' },
  { name: 'Guardamar del Segura', ru: 'Гуардамар', province: 'Alicante' },
  { name: 'Orihuela Costa', ru: 'Ориуэла-Коста', province: 'Alicante' },
  { name: 'Rojales', ru: 'Рохалес', province: 'Alicante' },
  { name: 'Benijófar', ru: 'Бенихофар', province: 'Alicante' },
  { name: 'Pilar de la Horadada', ru: 'Пилар-де-ла-Орадада', province: 'Alicante' },
  { name: 'Santa Pola', ru: 'Санта-Пола', province: 'Alicante' },
  { name: 'Calpe', ru: 'Кальпе', province: 'Alicante' },
  { name: 'Dénia', ru: 'Дения', province: 'Alicante' },
  { name: 'La Nucía', ru: 'Ла-Нусия', province: 'Alicante' },
  { name: 'Villajoyosa', ru: 'Вильяхойоса', province: 'Alicante' },
  { name: 'Sant Vicent del Raspeig', ru: 'Сан-Висенте-дель-Распеч', province: 'Alicante' },
  { name: 'Valencia', ru: 'Валенсия', province: 'Valencia' },
]

const PROVINCE_RU: Record<string, string> = {
  Alicante: 'Аликанте',
  Valencia: 'Валенсия',
  Murcia: 'Мурсия',
  Málaga: 'Малага',
  Madrid: 'Мадрид',
  Barcelona: 'Барселона',
  Sevilla: 'Севилья',
  Castellón: 'Кастельон',
  Almería: 'Альмерия',
  Baleares: 'Балеарские острова',
  Granada: 'Гранада',
  Cádiz: 'Кадис',
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

/** Приводит название города из источника к нашему написанию (Malaga → Málaga, VALENCIA → Valencia). */
export function canonicalCity(raw: string | null | undefined): string | null {
  const v = (raw || '').trim()
  if (!v) return null
  const f = fold(v)
  const known = EVENT_CITIES.find((c) => fold(c.name) === f || fold(c.ru) === f)
  if (known) return known.name
  if (['alacant', 'alicante/alacant', 'alacant/alicante', 'alicante (alacant)'].includes(f)) return 'Alicante'
  if (['guardamar', 'guardamar del segura'].includes(f)) return 'Guardamar del Segura'
  if (['orihuela-costa', 'orihuela costa'].includes(f)) return 'Orihuela Costa'
  if (['elx','elche/elx','elx/elche'].includes(f)) return 'Elche'
  if (['calp','calp/calpe','calpe/calp'].includes(f)) return 'Calpe'
  if (['san vicente del raspeig','sant vicent del raspeig','san vicente del raspeig/sant vicent del raspeig'].includes(f)) return 'Sant Vicent del Raspeig'
  if (f === 'valencia/valencia' || f === 'valencia, valencia') return 'Valencia'
  // «MADRID» → «Madrid»
  return v.length > 2 && v === v.toUpperCase() ? v.charAt(0) + v.slice(1).toLowerCase() : v
}
export function canonicalProvince(raw: string | null | undefined) {
  const value = (raw || '').trim()
  if (!value) return null
  const f = fold(value)
  if (['alicante','alacant','alicante/alacant','alacant/alicante'].includes(f)) return 'Alicante'
  if (['valencia','valencia/valencia'].includes(f)) return 'Valencia'
  if (['castellon','castello','castellon/castello'].includes(f)) return 'Castellón'
  return value
}
export const provinceForCity = (city: string | null | undefined) => {
  const c = canonicalCity(city)
  if (/^(?:castellon|castello)(?: de la plana)?$/.test(fold(c || ''))) return 'Castellón'
  const outside: Record<string,string> = {madrid:'Madrid',barcelona:'Barcelona',murcia:'Murcia',malaga:'Málaga',marbella:'Málaga',sevilla:'Sevilla'}
  if (outside[fold(c || '')]) return outside[fold(c || '')]
  return EVENT_CITIES.find((v) => v.name === c)?.province || null
}
export const cityRu = (city: string | null | undefined) => EVENT_CITIES.find((c) => c.name === city)?.ru || city || ''
export const provinceRu = (p: string | null | undefined) => (p ? PROVINCE_RU[p] || p : '')

export type EventStatus = 'scheduled' | 'cancelled' | 'postponed' | 'rescheduled'
export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  scheduled: 'По плану',
  cancelled: 'Отменено',
  postponed: 'Перенесено (дата уточняется)',
  rescheduled: 'Перенесено на новую дату',
}

export type ModerationStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'hidden'
export const MODERATION_LABELS: Record<ModerationStatus, string> = {
  draft: 'Черновик (импорт)',
  pending: 'Ждёт проверки',
  approved: 'Опубликовано',
  rejected: 'Отклонено',
  hidden: 'Скрыто',
}

/** Колонки, которые видит любой посетитель. */
export const PUBLIC_EVENT_COLUMNS_BASE =
  'id, slug, title, original_title, summary_ru, language, category, country, province, city, venue_name, address, lat, lng, starts_at, ends_at, time_unknown, timezone, is_free, price_min, price_max, currency, price_text, image_url, image_credit, source_url, ticket_url, organizer_name, origin, source_name, event_status, archived, updated_at'
/** С полями билетов AZUKITA Tickets (supabase/tickets.sql). */
export const PUBLIC_EVENT_COLUMNS = PUBLIC_EVENT_COLUMNS_BASE + ', ' + TICKET_EVENT_COLUMNS + ', restaurant_id'

export interface PublicEvent extends Partial<TicketEventFields> {
  restaurant_id?: string | null
  id: string
  slug: string
  title: string
  original_title: string | null
  summary_ru: string | null
  language: string | null
  category: EventCategory
  country: string
  province: string | null
  city: string | null
  venue_name: string | null
  address: string | null
  lat: number | null
  lng: number | null
  starts_at: string
  ends_at: string | null
  time_unknown: boolean
  timezone: string
  is_free: boolean | null
  price_min: number | null
  price_max: number | null
  currency: string
  price_text: string | null
  image_url: string | null
  image_credit: string | null
  source_url: string | null
  ticket_url: string | null
  organizer_name: string | null
  origin: 'import' | 'organizer' | 'admin'
  source_name: string | null
  event_status: EventStatus
  archived: boolean
  updated_at: string
}

// ---------------------------------------------------------------------------
// Даты и часовой пояс
// ---------------------------------------------------------------------------

/** Смещение часового пояса (в минутах) для момента времени. */
function tzOffsetMinutes(utcMs: number, tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return Math.round((asUtc - utcMs) / 60000)
}

/** Местные дата и время (например, в Мадриде) → момент времени в UTC (ISO). null — если данные некорректны. */
export function zonedToUtcIso(date: string, time: string | null | undefined, tz = EVENTS_TZ): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '')
  if (!d) return null
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time || '00:00')
  if (!t) return null
  const [y, mo, da] = [Number(d[1]), Number(d[2]), Number(d[3])]
  const [h, mi, s] = [Number(t[1]), Number(t[2]), Number(t[3] || 0)]
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59 || s > 59) return null
  const guess = Date.UTC(y, mo - 1, da, h, mi, s)
  let utc = guess - tzOffsetMinutes(guess, tz) * 60000
  utc = guess - tzOffsetMinutes(utc, tz) * 60000
  const out = new Date(utc)
  return Number.isNaN(out.getTime()) ? null : out.toISOString()
}

/** Дата YYYY-MM-DD в часовом поясе Мадрида. */
export function localDate(iso: string | Date, tz = EVENTS_TZ) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    typeof iso === 'string' ? new Date(iso) : iso
  )
}
export function localTime(iso: string, tz = EVENTS_TZ) {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}
export function addDays(date: string, days: number) {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** «пт, 12 декабря, 19:30» в часовом поясе события. */
export function formatEventWhen(e: Pick<PublicEvent, 'starts_at' | 'ends_at' | 'time_unknown' | 'timezone'>) {
  const tz = e.timezone || EVENTS_TZ
  const day = (iso: string) =>
    new Intl.DateTimeFormat('ru-RU', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'long' }).format(new Date(iso))
  const start = day(e.starts_at) + (e.time_unknown ? '' : `, ${localTime(e.starts_at, tz)}`)
  if (e.ends_at && localDate(e.ends_at, tz) !== localDate(e.starts_at, tz)) {
    return `${start} — ${day(e.ends_at)}`
  }
  return start
}

export function formatEventPrice(e: Pick<PublicEvent, 'is_free' | 'price_min' | 'price_max' | 'currency' | 'price_text'>) {
  if (e.is_free) return 'Бесплатно'
  const cur = e.currency === 'EUR' || !e.currency ? '€' : ` ${e.currency}`
  const fmt = (n: number) => (Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(2))
  if (e.price_min != null && e.price_max != null && Number(e.price_max) > Number(e.price_min)) {
    return `${fmt(e.price_min)}–${fmt(e.price_max)}${cur}`
  }
  if (e.price_min != null) return `от ${fmt(e.price_min)}${cur}`
  if (e.price_text) return e.price_text
  return 'Цена уточняется'
}

export function eventPlace(e: Pick<PublicEvent, 'city' | 'venue_name'>) {
  return [cityRu(e.city), e.venue_name].filter(Boolean).join(', ')
}

export const eventPath = (slug: string) => `/events/${encodeURIComponent(slug)}`

// ---------------------------------------------------------------------------
// Фильтры публичной афиши (общие для страницы и сервера)
// ---------------------------------------------------------------------------
export type WhenFilter = 'all' | 'today' | 'tomorrow' | 'weekend' | 'dates'
export interface EventFilters {
  q: string
  province: string
  city: string
  category: string
  when: WhenFilter
  from: string
  to: string
  price: '' | 'free' | 'paid'
  page: number
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const clean = (v: unknown, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function parseEventFilters(sp: Record<string, string | string[] | undefined>): EventFilters {
  const one = (k: string) => {
    const v = sp[k]
    return Array.isArray(v) ? v[0] : v
  }
  const when = clean(one('when'), 10) as WhenFilter
  const price = clean(one('price'), 5)
  const page = Math.min(500, Math.max(1, parseInt(clean(one('page'), 4) || '1', 10) || 1))
  const category = clean(one('category'), 20)
  return {
    q: clean(one('q'), 80).replace(/[%_\\,()]/g, ' ').trim(),
    province: clean(one('province'), 60),
    city: clean(one('city'), 60),
    category: isEventCategory(category) ? category : '',
    when: ['today', 'tomorrow', 'weekend', 'dates'].includes(when) ? when : 'all',
    from: DATE_RE.test(clean(one('from'), 10)) ? clean(one('from'), 10) : '',
    to: DATE_RE.test(clean(one('to'), 10)) ? clean(one('to'), 10) : '',
    price: price === 'free' || price === 'paid' ? price : '',
    page,
  }
}

export function filtersToQuery(f: Partial<EventFilters>) {
  const p = new URLSearchParams()
  if (f.q) p.set('q', f.q)
  if (f.province) p.set('province', f.province)
  if (f.city) p.set('city', f.city)
  if (f.category) p.set('category', f.category)
  if (f.when && f.when !== 'all') p.set('when', f.when)
  if (f.when === 'dates' && f.from) p.set('from', f.from)
  if (f.when === 'dates' && f.to) p.set('to', f.to)
  if (f.price) p.set('price', f.price)
  if (f.page && f.page > 1) p.set('page', String(f.page))
  const s = p.toString()
  return s ? `?${s}` : ''
}

/** Диапазон дат (по Мадриду) для фильтра «сегодня / завтра / выходные / даты». */
export function dateRange(f: Pick<EventFilters, 'when' | 'from' | 'to'>, today: string): { from: string; to: string | null } {
  if (f.when === 'today') return { from: today, to: today }
  if (f.when === 'tomorrow') return { from: addDays(today, 1), to: addDays(today, 1) }
  if (f.when === 'weekend') {
    const dow = new Date(today + 'T12:00:00Z').getUTCDay() // 0 — воскресенье
    if (dow === 0) return { from: today, to: today }
    const sat = addDays(today, 6 - dow)
    return { from: dow === 6 ? today : addDays(sat, -1), to: addDays(sat, 1) } // пятница–воскресенье
  }
  if (f.when === 'dates') {
    const from = f.from && f.from >= today ? f.from : today
    const to = f.to && f.to >= from ? f.to : null
    return { from, to }
  }
  return { from: today, to: null }
}

export type SourceKind = 'ticketmaster' | 'madrid_open_data' | 'ics' | 'rss' | 'jsonld'
export const SOURCE_KIND_LABELS: Record<SourceKind, string> = {
  ticketmaster: 'Ticketmaster API',
  madrid_open_data: 'Открытые данные Мадрида (JSON)',
  ics: 'Календарь iCal (.ics)',
  rss: 'RSS с датами событий (ev:startdate)',
  jsonld: 'Страница с разметкой Schema.org Event',
}

// ── SEO: на чём фокусируется афиша ─────────────────────────────────────────
// Агентство работает на Коста-Бланке и в Валенсии, поэтому в поиске продвигаем
// только события этого региона. Остальные города видны посетителям, но закрыты от индекса.
// Афиша работает только по Коста-Бланке и Валенсии (провинции Аликанте и Валенсия):
// события других регионов не импортируются и не показываются.
export const SEO_REGION_PROVINCES = ['Alicante', 'Valencia']
const SEO_REGION_FOLDED = new Set(['alicante', 'alacant', 'valencia', 'valència'])
const foldProvince = (p: string) => p.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Событие из региона афиши (провинции Аликанте и Валенсия). */
export function isSeoRegion(province: string | null | undefined, city?: string | null): boolean {
  const p = provinceForCity(city) || canonicalProvince(province)
  return !!p && SEO_REGION_FOLDED.has(foldProvince(p))
}

/** Фильтр PostgREST для запросов к таблице events: только регион афиши. */
export const REGION_OR_FILTER = `province.in.(${SEO_REGION_PROVINCES.join(',')}),city.in.(${EVENT_CITIES.map((c) => c.name).join(',')})`

export const IMPORT_PLACEHOLDER = 'Подробности программы уточняйте по ссылке на источник.'
/** Через сколько дней после окончания импортированное событие отдаёт 404. */
export const IMPORTED_PAST_TTL_DAYS = 90

/** Импортированное событие без собственного описания — «тонкая» страница, в индекс не пускаем. */
export function isThinEvent(e: Pick<PublicEvent, 'origin' | 'summary_ru'>): boolean {
  if (e.origin !== 'import') return false
  const s = (e.summary_ru || '').trim()
  return !s || s.includes(IMPORT_PLACEHOLDER) || s.length < 200
}

/** Время окончания события (или начала, если окончание не указано), мс. */
export const eventEndMs = (e: Pick<PublicEvent, 'starts_at' | 'ends_at'>) => new Date(e.ends_at || e.starts_at).getTime()

export function isPastEvent(e: Pick<PublicEvent, 'archived' | 'starts_at' | 'ends_at'>, now = Date.now()): boolean {
  return e.archived || eventEndMs(e) < now
}

/** Можно ли показывать страницу события поисковикам. */
export function isIndexableEvent(e: PublicEvent, now = Date.now()): boolean {
  return !isPastEvent(e, now) && e.event_status !== 'cancelled' && isSeoRegion(e.province, e.city) && !isThinEvent(e)
}

// Какие категории специалистов подходят к событию (для ссылок с афиши на витрину)
export const EVENT_TO_SPECIALIST_SLUGS: Record<EventCategory, string[]> = {
  concerts: ['muzykant', 'kaver-gruppa', 'vokalist'],
  festivals: ['artist', 'tantsevalnoe-shou', 'dj'],
  parties: ['dj', 'vedushchiy', 'fotobudka'],
  theatre: ['artist', 'fokusnik', 'tantsevalnoe-shou'],
  standup: ['vedushchiy', 'artist', 'kvizy-i-igry'],
  kids: ['animator', 'detskie-prazdniki', 'shou-mylnykh-puzyrey'],
  exhibitions: ['fotograf', 'dekorator', 'florist'],
  fairs: ['prokat-dekora', 'keytering', 'dekorator'],
  sport: ['fotograf', 'videograf', 'aerosyomka'],
  quiz: ['kvizy-i-igry', 'vedushchiy', 'dj'],
  workshops: ['dekorator', 'florist', 'fotograf'],
  food: ['keytering', 'ploshchadka', 'muzykant'],
  networking: ['ploshchadka', 'vedushchiy', 'fotograf'],
  free_city: ['vedushchiy', 'dj', 'fotograf'],
  other: ['vedushchiy', 'dj', 'fotograf'],
}
