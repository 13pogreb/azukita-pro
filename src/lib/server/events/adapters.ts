// Адаптеры источников афиши. Каждый превращает ответ источника в единый формат ImportedEvent.
// Ничего не выдумываем: если в источнике нет поля — оставляем пустым.

import { categoryInfo, cityRu, canonicalCity, canonicalProvince, EVENTS_TZ, provinceForCity, zonedToUtcIso, type EventCategory, type EventStatus } from '@/lib/events'
import { safeFetchText } from './safeFetch'
import { featuredSource, parseVbSpaces, chaikaDetails, livesicAlicanteApi, parseLivesicAlicante } from './smartSources'
import { coord, excerpt, guessCategory, plain, safeHttpsUrl, safeHttpUrl, toNumber } from './text'

export interface ImportedEvent {
  external_id: string
  title: string
  original_title: string | null
  source_excerpt: string | null
  summary_ru?: string | null
  language: string | null
  category: EventCategory
  city: string | null
  province: string | null
  venue_name: string | null
  address: string | null
  lat: number | null
  lng: number | null
  starts_at: string
  ends_at: string | null
  time_unknown: boolean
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
  event_status: EventStatus
}

export interface SourceRow {
  id: string
  name: string
  kind: 'ticketmaster' | 'madrid_open_data' | 'ics' | 'rss' | 'jsonld'
  url: string | null
  default_city: string | null
  default_province: string | null
  default_category: string | null
  max_events: number
}

export interface AdapterContext {
  allowedDomains: string[]
  cities: string[]
  daysAhead: number
  limit: number
  deadline: number // Date.now() после которого прекращаем работу
}

const isFutureEnough = (startIso: string, endIso: string | null, daysAhead: number) => {
  const now = Date.now()
  const lastMoment = new Date(endIso || startIso).getTime()
  const start = new Date(startIso).getTime()
  return lastMoment >= now - 60 * 60 * 1000 && start <= now + daysAhead * 86400000
}

function finalize(
  partial: Omit<ImportedEvent, 'category' | 'province' | 'currency' | 'event_status'> &
    Partial<Pick<ImportedEvent, 'category' | 'province' | 'currency' | 'event_status'>>,
  source: SourceRow,
  extraCategoryText = ''
): ImportedEvent {
  const city = canonicalCity(partial.city || source.default_city)
  const category = partial.category || (source.default_category as EventCategory | null) || guessCategory(partial.title, extraCategoryText, partial.source_excerpt)
  const cancelled = /^(?:anulado|anulada|cancelado|cancelada|suspendido|suspendida|cancelled|canceled)\b/i.test(partial.title.trim())
  return {
    ...partial,
    summary_ru: partial.summary_ru || (/\p{Script=Cyrillic}/u.test(partial.source_excerpt || '') ? partial.source_excerpt : `${categoryInfo(category).label}: «${partial.title}».${city ? ` Город: ${cityRu(city)}.` : ''}${partial.venue_name ? ` Площадка: ${partial.venue_name}.` : ''} Подробности программы уточняйте по ссылке на источник.`),
    city,
    province: provinceForCity(city) || canonicalProvince(partial.province) || (!partial.city || city === canonicalCity(source.default_city) ? canonicalProvince(source.default_province) : null),
    currency: partial.currency || 'EUR',
    event_status: cancelled ? 'cancelled' : partial.event_status || 'scheduled',
    category,
  }
}

// ---------------------------------------------------------------------------
// Ticketmaster Discovery API v2 (бесплатно, 5000 запросов в сутки, 5 в секунду)
// https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/
// ---------------------------------------------------------------------------
interface TmEvent {
  id: string
  name?: string
  url?: string
  info?: string
  pleaseNote?: string
  images?: { url?: string; ratio?: string; width?: number; fallback?: boolean }[]
  dates?: {
    start?: { localDate?: string; localTime?: string; dateTime?: string; timeTBA?: boolean; noSpecificTime?: boolean; dateTBD?: boolean }
    end?: { localDate?: string; localTime?: string; dateTime?: string }
    timezone?: string
    status?: { code?: string }
  }
  classifications?: { segment?: { name?: string }; genre?: { name?: string }; subGenre?: { name?: string } }[]
  priceRanges?: { min?: number; max?: number; currency?: string }[]
  promoter?: { name?: string }
  _embedded?: {
    venues?: {
      name?: string
      city?: { name?: string }
      state?: { name?: string }
      address?: { line1?: string }
      location?: { latitude?: string; longitude?: string }
    }[]
  }
}

const TM_STATUS: Record<string, EventStatus> = {
  cancelled: 'cancelled',
  canceled: 'cancelled',
  postponed: 'postponed',
  rescheduled: 'rescheduled',
}

function tmCategory(e: TmEvent): EventCategory | undefined {
  const c = e.classifications?.[0]
  const seg = (c?.segment?.name || '').toLowerCase()
  const genre = `${c?.genre?.name || ''} ${c?.subGenre?.name || ''}`.toLowerCase()
  if (/comedy/.test(genre)) return 'standup'
  if (/family|children/.test(genre)) return 'kids'
  if (seg === 'music') return /festival/i.test(e.name || '') ? 'festivals' : 'concerts'
  if (seg === 'sports') return 'sport'
  if (seg === 'arts & theatre') return 'theatre'
  return undefined
}

function tmImage(e: TmEvent) {
  const imgs = (e.images || []).filter((i) => i.url && !i.fallback)
  const best =
    imgs.filter((i) => i.ratio === '16_9' && (i.width || 0) <= 1100).sort((a, b) => (b.width || 0) - (a.width || 0))[0] ||
    imgs.sort((a, b) => (b.width || 0) - (a.width || 0))[0]
  return safeHttpsUrl(best?.url)
}

export async function fetchTicketmaster(source: SourceRow, ctx: AdapterContext): Promise<ImportedEvent[]> {
  const key = process.env.TICKETMASTER_API_KEY
  if (!key) throw new Error('Не задан ключ TICKETMASTER_API_KEY')
  const out: ImportedEvent[] = []
  const start = new Date()
  const end = new Date(Date.now() + ctx.daysAhead * 86400000)
  const fmt = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
  const perCity = Math.max(5, Math.min(100, Math.ceil(ctx.limit / Math.max(1, ctx.cities.length))))
  for (const city of ctx.cities) {
    if (Date.now() > ctx.deadline || out.length >= ctx.limit) break
    const params = new URLSearchParams({
      apikey: key,
      countryCode: 'ES',
      city,
      size: String(perCity),
      sort: 'date,asc',
      startDateTime: fmt(start),
      endDateTime: fmt(end),
      locale: '*',
    })
    let data: { _embedded?: { events?: TmEvent[] } } | null = null
    try {
      const { text } = await safeFetchText(
        `https://app.ticketmaster.com/discovery/v2/events.json?${params}`,
        ctx.allowedDomains,
        { timeoutMs: 8000, maxBytes: 4 * 1024 * 1024, accept: 'application/json' }
      )
      data = JSON.parse(text)
    } catch (e) {
      // Ключ API не должен попасть в журнал: показываем только текст ошибки
      const msg = String(e instanceof Error ? e.message : e).replace(key, '***')
      if (/401|403/.test(msg)) throw new Error('Ticketmaster не принял ключ API')
      if (/429/.test(msg)) break // лимит запросов — продолжим завтра
      continue
    }
    for (const e of data?._embedded?.events || []) {
      const t = plain(e.name, 200)
      if (!e.id || !t) continue
      const tz = e.dates?.timezone || EVENTS_TZ
      const s = e.dates?.start
      if (!s || s.dateTBD) continue
      const timeUnknown = Boolean(s.timeTBA || s.noSpecificTime || !s.localTime)
      const startsAt = s.dateTime && !timeUnknown ? new Date(s.dateTime).toISOString() : s.localDate ? zonedToUtcIso(s.localDate, s.localTime || '00:00', tz) : null
      if (!startsAt) continue
      const endLocal = e.dates?.end
      const endsAt = endLocal?.dateTime
        ? new Date(endLocal.dateTime).toISOString()
        : endLocal?.localDate
          ? zonedToUtcIso(endLocal.localDate, endLocal.localTime || '23:59', tz)
          : null
      if (!isFutureEnough(startsAt, endsAt, ctx.daysAhead)) continue
      const v = e._embedded?.venues?.[0]
      const pr = e.priceRanges?.[0]
      const url = safeHttpsUrl(e.url)
      out.push(
        finalize(
          {
            external_id: `tm:${e.id}`.slice(0, 200),
            title: t,
            original_title: t,
            source_excerpt: excerpt(e.info || e.pleaseNote),
            language: null,
            category: tmCategory(e),
            city: plain(v?.city?.name, 80) || city,
            province: null,
            venue_name: plain(v?.name, 200),
            address: plain(v?.address?.line1, 300),
            lat: coord(v?.location?.latitude, 90),
            lng: coord(v?.location?.longitude),
            starts_at: startsAt,
            ends_at: endsAt && endsAt >= startsAt ? endsAt : null,
            time_unknown: timeUnknown,
            is_free: null,
            price_min: typeof pr?.min === 'number' ? pr.min : null,
            price_max: typeof pr?.max === 'number' ? pr.max : null,
            currency: (pr?.currency || 'EUR').slice(0, 3).toUpperCase(),
            price_text: null,
            image_url: tmImage(e),
            image_credit: 'Ticketmaster',
            source_url: url,
            ticket_url: url,
            organizer_name: plain(e.promoter?.name, 200),
            event_status: TM_STATUS[(e.dates?.status?.code || '').toLowerCase()] || 'scheduled',
          },
          source,
          `${e.classifications?.[0]?.segment?.name || ''} ${e.classifications?.[0]?.genre?.name || ''}`
        )
      )
    }
    // Не больше 5 запросов в секунду
    await new Promise((r) => setTimeout(r, 250))
  }
  return out.slice(0, ctx.limit)
}

// ---------------------------------------------------------------------------
// Открытые данные мэрии Мадрида: «Actividades culturales y de ocio municipal en los próximos 100 días»
// JSON-LD с массивом @graph. Лицензия CC BY 4.0 (указываем источник).
// ---------------------------------------------------------------------------
interface MadridItem {
  id?: string | number
  title?: string
  description?: string
  free?: number | string | boolean
  price?: string
  dtstart?: string
  dtend?: string
  time?: string
  link?: string
  'event-location'?: string
  '@type'?: string
  audience?: string
  address?: { area?: { locality?: string; 'street-address'?: string; 'postal-code'?: string } }
  location?: { latitude?: number | string; longitude?: number | string }
  organization?: { 'organization-name'?: string }
}

function madridDate(raw: string | undefined, time: string | undefined, fallbackTime: string) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(raw || '')
  if (!m) return { iso: null as string | null, unknown: true }
  const t = time && /^\d{1,2}:\d{2}$/.test(time.trim()) ? time.trim() : m[2] && m[2] !== '00:00' ? m[2] : null
  return { iso: zonedToUtcIso(m[1], t || fallbackTime, EVENTS_TZ), unknown: !t }
}

export async function fetchMadridOpenData(source: SourceRow, ctx: AdapterContext): Promise<ImportedEvent[]> {
  if (!source.url) throw new Error('У источника не указан адрес')
  const { text } = await safeFetchText(source.url, ctx.allowedDomains, { timeoutMs: 15000, maxBytes: 8 * 1024 * 1024 })
  const json = JSON.parse(text) as { '@graph'?: MadridItem[] }
  const out: ImportedEvent[] = []
  for (const it of json['@graph'] || []) {
    if (out.length >= ctx.limit) break
    const title = plain(it.title, 200)
    if (!title || it.id == null) continue
    const start = madridDate(it.dtstart, it.time, '00:00')
    if (!start.iso) continue
    const end = madridDate(it.dtend, undefined, '23:59')
    const endsAt = end.iso && end.iso > start.iso ? end.iso : null
    if (!isFutureEnough(start.iso, endsAt, ctx.daysAhead)) continue
    const typeTail = decodeURIComponent(String(it['@type'] || '').split('/').pop() || '')
    const free = it.free === 1 || it.free === '1' || it.free === true
    const price = plain(it.price, 120)
    const area = it.address?.area
    const audience = plain(it.audience, 80) || ''
    out.push(
      finalize(
        {
          external_id: `madrid:${it.id}`.slice(0, 200),
          title,
          original_title: title,
          source_excerpt: excerpt(it.description),
          language: 'Испанский',
          city: 'Madrid',
          province: 'Madrid',
          venue_name: plain(it['event-location'], 200),
          address: plain([area?.['street-address'], area?.['postal-code']].filter(Boolean).join(', '), 300),
          lat: coord(it.location?.latitude, 90),
          lng: coord(it.location?.longitude),
          starts_at: start.iso,
          ends_at: endsAt,
          time_unknown: start.unknown,
          is_free: free ? true : price ? false : null,
          price_min: free ? null : toNumber(price),
          price_max: null,
          price_text: free ? null : price,
          image_url: null,
          image_credit: null,
          source_url: safeHttpUrl(it.link),
          ticket_url: null,
          organizer_name: plain(it.organization?.['organization-name'], 200),
          category: /infantil|niños|familia/i.test(audience) ? 'kids' : undefined,
        },
        source,
        typeTail.replace(/([a-z])([A-Z])/g, '$1 $2')
      )
    )
    // Бесплатное муниципальное мероприятие без явной категории
    const last = out[out.length - 1]
    if (free && last.category === 'other') last.category = 'free_city'
  }
  return out
}

// ---------------------------------------------------------------------------
// iCalendar (.ics) — многие музеи, театры и мэрии публикуют календари в этом формате
// ---------------------------------------------------------------------------
function icsUnfold(text: string) {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '')
}
function icsUnescape(v: string) {
  return v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')
}
function icsDate(value: string, params: string): { iso: string | null; unknown: boolean } {
  const tz = /TZID=([^;:]+)/.exec(params)?.[1] || EVENTS_TZ
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim())
  if (!m) return { iso: null, unknown: true }
  const date = `${m[1]}-${m[2]}-${m[3]}`
  if (!m[4]) return { iso: zonedToUtcIso(date, '00:00', EVENTS_TZ), unknown: true }
  if (m[7]) return { iso: new Date(`${date}T${m[4]}:${m[5]}:${m[6] || '00'}Z`).toISOString(), unknown: false }
  let iso: string | null = null
  try {
    iso = zonedToUtcIso(date, `${m[4]}:${m[5]}`, tz)
  } catch {
    iso = zonedToUtcIso(date, `${m[4]}:${m[5]}`, EVENTS_TZ)
  }
  return { iso, unknown: false }
}

export async function fetchIcs(source: SourceRow, ctx: AdapterContext): Promise<ImportedEvent[]> {
  if (!source.url) throw new Error('У источника не указан адрес')
  const api = livesicAlicanteApi(source.url, ctx.daysAhead, ctx.limit)
  if (api) {
    const { text } = await safeFetchText(api, ctx.allowedDomains, { accept: 'application/json', timeoutMs: 8000, maxBytes: 4 * 1024 * 1024 })
    return parseLivesicAlicante(text).filter(e => isFutureEnough(e.start, e.end, ctx.daysAhead)).slice(0,ctx.limit).map(e => {
      const item = finalize({
        external_id: `livesic:${e.id}`, title: e.title, original_title: e.title,
        source_excerpt: excerpt(e.description), language: null, city: e.city, province: e.province,
        venue_name: e.venue, address: e.address, lat: null, lng: null,
        starts_at: e.start, ends_at: e.end, time_unknown: false, is_free: e.free,
        price_min: e.price, price_max: null, price_text: null, currency: e.currency,
        image_url: null, image_credit: null, source_url: e.sourceUrl, ticket_url: e.ticketUrl,
        organizer_name: e.organizer,
      },source,e.categoryHint)
      return { ...item, summary_ru: `${categoryInfo(item.category).label}: «${item.title}». Город: ${cityRu(item.city)}.${item.venue_name ? ` Площадка: ${item.venue_name}.` : ''} Подробности программы уточняйте по ссылке на источник. Данные: Livesic (livesic.com), CC BY 4.0.` }
    })
  }
  const { text } = await safeFetchText(source.url, ctx.allowedDomains, { accept: 'text/calendar' })
  const out: ImportedEvent[] = []
  const blocks = icsUnfold(text).split('BEGIN:VEVENT').slice(1)
  for (const block of blocks) {
    if (out.length >= ctx.limit) break
    const body = block.split('END:VEVENT')[0]
    const props: Record<string, { params: string; value: string }> = {}
    for (const line of body.split('\n')) {
      const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/.exec(line)
      if (m && !props[m[1]]) props[m[1]] = { params: m[2], value: m[3] }
    }
    const title = plain(icsUnescape(props.SUMMARY?.value || ''), 200)
    const uid = props.UID?.value?.trim()
    if (!title || !uid || !props.DTSTART) continue
    const start = icsDate(props.DTSTART.value, props.DTSTART.params)
    if (!start.iso) continue
    const end = props.DTEND ? icsDate(props.DTEND.value, props.DTEND.params) : null
    const endsAt = end?.iso && end.iso > start.iso ? end.iso : null
    if (!isFutureEnough(start.iso, endsAt, ctx.daysAhead)) continue
    const location = plain(icsUnescape(props.LOCATION?.value || ''), 300)
    const description = icsUnescape(props.DESCRIPTION?.value || '')
    const price = /(?:precio\s*:\s*|desde\s+|entradas\s+desde\s+)(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:€|EUR)/i.exec(description)
    const amount = price ? toNumber(price[1]) : null
    const free = amount === 0 || /(?:precio\s*:\s*gratis|entrada gratuita|acceso gratuito)/i.test(description)
    const ticket = /(?:entradas|tickets|venta de entradas)\s*:\s*(https:\/\/[^\s<>"]+)/i.exec(description)
    out.push(
      finalize(
        {
          external_id: `ics:${uid}`.slice(0, 200),
          title,
          original_title: title,
          source_excerpt: excerpt(description),
          language: null,
          city: null,
          province: null,
          venue_name: location ? location.split(',')[0].slice(0, 200) : null,
          address: location,
          lat: null,
          lng: null,
          starts_at: start.iso,
          ends_at: endsAt,
          time_unknown: start.unknown,
          is_free: free ? true : amount != null ? false : null,
          price_min: free ? null : amount,
          price_max: null,
          price_text: null,
          image_url: null,
          image_credit: null,
          source_url: safeHttpUrl(props.URL?.value) || source.url,
          ticket_url: safeHttpsUrl(ticket?.[1]),
          organizer_name: plain(/CN=([^;:]+)/.exec(props.ORGANIZER?.params || '')?.[1]?.replace(/"/g, ''), 200),
          event_status: (props.STATUS?.value || '').trim().toUpperCase() === 'CANCELLED' ? 'cancelled' : 'scheduled',
        },
        source,
        props.CATEGORIES?.value || ''
      )
    )
  }
  return out
}

// ---------------------------------------------------------------------------
// Schema.org Event (JSON-LD) на страницах официальных сайтов
// ---------------------------------------------------------------------------
type Json = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? (v[0] as string) : undefined)
const obj = (v: unknown): Json | undefined => (Array.isArray(v) ? obj(v[0]) : v && typeof v === 'object' ? (v as Json) : undefined)

function collectEvents(node: unknown, acc: Json[], depth = 0) {
  if (depth > 6 || acc.length > 500 || !node) return
  if (Array.isArray(node)) {
    for (const n of node) collectEvents(n, acc, depth + 1)
    return
  }
  if (typeof node !== 'object') return
  const o = node as Json
  const types = ([] as unknown[]).concat(o['@type'] ?? [])
  if (types.some((t) => typeof t === 'string' && /Event$/.test(t))) acc.push(o)
  if (o['@graph']) collectEvents(o['@graph'], acc, depth + 1)
  if (o.itemListElement) collectEvents(o.itemListElement, acc, depth + 1)
  if (o.item) collectEvents(o.item, acc, depth + 1)
}

function parseJsonLdDate(raw: string | undefined): { iso: string | null; unknown: boolean } {
  if (!raw) return { iso: null, unknown: true }
  const s = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { iso: zonedToUtcIso(s, '00:00'), unknown: true }
  const local = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(s)
  if (local) return { iso: zonedToUtcIso(local[1], local[2]), unknown: false }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? { iso: null, unknown: true } : { iso: d.toISOString(), unknown: false }
}

const LD_STATUS: Record<string, EventStatus> = {
  EventCancelled: 'cancelled',
  EventPostponed: 'postponed',
  EventRescheduled: 'rescheduled',
}

export async function fetchJsonLd(source: SourceRow, ctx: AdapterContext): Promise<ImportedEvent[]> {
  if (!source.url) throw new Error('У источника не указан адрес')
  const featured = featuredSource(source.url)
  const { text, finalUrl } = await safeFetchText(source.url, ctx.allowedDomains, { accept: 'text/html', timeoutMs: Math.max(1000, Math.min(8000, ctx.deadline - Date.now())) })
  if (featured === 'vbspaces') {
    const rows = parseVbSpaces(text)
    if (!rows.length) throw new Error('VB Spaces: карточки не распознаны — проверить формат')
    return rows.flatMap((row): ImportedEvent[] => {
      const startsAt = zonedToUtcIso(row.date, row.time, EVENTS_TZ)
      if (!startsAt || !isFutureEnough(startsAt, null, ctx.daysAhead)) return []
      return [finalize({
        external_id: 'vb:' + row.id, title: row.title, original_title: row.title,
        source_excerpt: excerpt(row.excerpt), summary_ru: `«${row.title}». Город: Аликанте. Площадка: VB Spaces. Подробности программы уточняйте по ссылке на источник.`, language: row.language,
        city: 'Alicante', province: 'Alicante', venue_name: 'VB Spaces',
        address: 'Avinguda d’Elx, 186, Alicante', lat: null, lng: null,
        starts_at: startsAt, ends_at: null, time_unknown: !row.time,
        is_free: row.price === null ? null : row.price === 0, price_min: row.price,
        price_max: null, price_text: null, currency: 'EUR', image_url: null, image_credit: null,
        source_url: row.pageUrl, ticket_url: row.ticketUrl, organizer_name: null, event_status: row.status,
      }, source, row.categoryHint)]
    }).slice(0, ctx.limit)
  }
  if (featured === 'chaika') {
    const urls = chaikaDetails(text, Math.min(ctx.limit, 8))
    // At most eight same-host event detail pages, in batches of two, within cron deadline.
    const out: ImportedEvent[] = []
    let failures = 0
    for (let i=0; i<urls.length && Date.now()+1000<ctx.deadline; i+=2) {
      const batch = await Promise.allSettled(urls.slice(i,i+2).map(async url => {
        const detail = await safeFetchText(url,ctx.allowedDomains,{accept:'text/html',timeoutMs:Math.max(500,Math.min(5000,ctx.deadline-Date.now()))})
        return parseJsonLdEvents(detail.text,detail.finalUrl,source,ctx,true)
      }))
      for (const result of batch) {
        if (result.status==='fulfilled') out.push(...result.value)
        else failures++
      }
    }
    if (!out.length && failures) throw new Error('CHAIKA: не удалось прочитать карточки')
    return out.slice(0,ctx.limit)
  }
  return parseJsonLdEvents(text,finalUrl,source,ctx)
}

function parseJsonLdEvents(text: string, finalUrl: string, source: SourceRow, ctx: AdapterContext, chaika = false): ImportedEvent[] {
  const found: Json[] = []
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) && found.length < 500) {
    try {
      collectEvents(JSON.parse(m[1].trim()), found)
    } catch {
      // битый JSON на странице — пропускаем
    }
  }
  const out: ImportedEvent[] = []
  for (const e of found) {
    if (out.length >= ctx.limit) break
    let title = plain(str(e.name), 200)
    const start = parseJsonLdDate(str(e.startDate))
    if (!title || !start.iso) continue
    const end = parseJsonLdDate(str(e.endDate))
    const endsAt = end.iso && end.iso > start.iso ? end.iso : null
    if (!isFutureEnough(start.iso, endsAt, ctx.daysAhead)) continue
    const loc = obj(e.location)
    const addr = obj(loc?.address)
    const country = str(addr?.addressCountry) || str(obj(addr?.addressCountry)?.name)
    if (country && !/^(?:ES|ESP|España|Spain)$/i.test(country.trim())) continue
    if (chaika && title) {
      const suffix = ' — ' + (str(addr?.addressLocality) || '') + ', ' + (str(loc?.name) || '')
      if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim()
    }
    const addressText =
      typeof loc?.address === 'string'
        ? (loc.address as string)
        : [str(addr?.streetAddress), str(addr?.postalCode), str(addr?.addressLocality)].filter(Boolean).join(', ')
    const offers = obj(e.offers)
    const priceNum = toNumber(offers?.price ?? offers?.lowPrice)
    const pageUrl = safeHttpUrl(str(e.url) ? new URL(str(e.url)!, finalUrl).toString() : finalUrl)
    const statusTail = String(str(e.eventStatus) || '').split('/').pop() || ''
    const image = obj(e.image)
    out.push(
      finalize(
        {
          external_id: (chaika ? 'chaika:' + (str(e['@id']) || pageUrl || title) : `ld:${(str(e['@id']) || pageUrl || '') + '|' + title + '|' + start.iso}`).slice(0, 200),
          title,
          original_title: title,
          source_excerpt: excerpt(str(e.description)),
          summary_ru: chaika ? `«${title}». Подробности программы уточняйте по ссылке на источник.` : undefined,
          // CHAIKA uses inLanguage for the page locale, not the performance language.
          language: chaika ? null : plain(str(e.inLanguage), 40),
          city: plain(str(addr?.addressLocality), 80),
          province: plain(str(addr?.addressRegion), 80),
          venue_name: plain(str(loc?.name), 200),
          address: plain(addressText, 300),
          lat: coord(obj(loc?.geo)?.latitude, 90),
          lng: coord(obj(loc?.geo)?.longitude),
          starts_at: start.iso,
          ends_at: endsAt,
          time_unknown: start.unknown,
          is_free: e.isAccessibleForFree === true || priceNum === 0 ? true : priceNum ? false : null,
          price_min: priceNum && priceNum > 0 ? priceNum : null,
          price_max: toNumber(offers?.highPrice),
          currency: (str(offers?.priceCurrency) || 'EUR').slice(0, 3).toUpperCase(),
          price_text: null,
          image_url: chaika ? null : safeHttpsUrl(str(e.image) || str(image?.url)),
          image_credit: chaika ? null : source.name,
          source_url: pageUrl,
          ticket_url: safeHttpUrl(str(offers?.url)),
          organizer_name: chaika ? 'CHAIKA' : plain(str(obj(e.organizer)?.name), 200),
          category: chaika && ([] as unknown[]).concat(e['@type'] ?? []).includes('MusicEvent') ? 'concerts' : undefined,
          event_status: LD_STATUS[statusTail] || 'scheduled',
        },
        source
      )
    )
  }
  return out
}

// ---------------------------------------------------------------------------
// RSS. Берём только записи, где есть дата самого мероприятия (модуль RSS Events: ev:startdate).
// Дату публикации новости за дату события не выдаём.
// ---------------------------------------------------------------------------
export async function fetchRss(source: SourceRow, ctx: AdapterContext): Promise<ImportedEvent[]> {
  if (!source.url) throw new Error('У источника не указан адрес')
  const { text } = await safeFetchText(source.url, ctx.allowedDomains, { accept: 'application/rss+xml, application/xml' })
  const out: ImportedEvent[] = []
  const tag = (item: string, name: string) => {
    const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(item)
    return m ? m[1] : undefined
  }
  for (const item of text.split(/<item[\s>]/i).slice(1)) {
    if (out.length >= ctx.limit) break
    const title = plain(tag(item, 'title'), 200)
    const startRaw = plain(tag(item, 'ev:startdate'), 40)
    if (!title || !startRaw) continue
    const start = parseJsonLdDate(startRaw)
    if (!start.iso) continue
    const end = parseJsonLdDate(plain(tag(item, 'ev:enddate'), 40) || undefined)
    const endsAt = end.iso && end.iso > start.iso ? end.iso : null
    if (!isFutureEnough(start.iso, endsAt, ctx.daysAhead)) continue
    const link = safeHttpUrl(plain(tag(item, 'link'), 800))
    const guid = plain(tag(item, 'guid'), 200) || link || title + start.iso
    const location = plain(tag(item, 'ev:location'), 300)
    out.push(
      finalize(
        {
          external_id: `rss:${guid}`.slice(0, 200),
          title,
          original_title: title,
          source_excerpt: excerpt(tag(item, 'description')),
          language: null,
          city: null,
          province: null,
          venue_name: location ? location.split(',')[0].slice(0, 200) : null,
          address: location,
          lat: null,
          lng: null,
          starts_at: start.iso,
          ends_at: endsAt,
          time_unknown: start.unknown,
          is_free: null,
          price_min: null,
          price_max: null,
          price_text: null,
          image_url: null,
          image_credit: null,
          source_url: link,
          ticket_url: null,
          organizer_name: plain(tag(item, 'ev:organizer'), 200),
        },
        source,
        plain(tag(item, 'ev:type') || tag(item, 'category'), 200) || ''
      )
    )
  }
  return out
}

export const ADAPTERS: Record<SourceRow['kind'], (s: SourceRow, c: AdapterContext) => Promise<ImportedEvent[]>> = {
  ticketmaster: fetchTicketmaster,
  madrid_open_data: fetchMadridOpenData,
  ics: fetchIcs,
  jsonld: fetchJsonLd,
  rss: fetchRss,
}

