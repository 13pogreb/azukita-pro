'use cache'

// Данные публичной афиши: только одобренные мероприятия и только публичные колонки.
// Фильтры и пагинация выполняются в базе; результат кешируется на несколько минут (тег events).

import { createClient } from '@supabase/supabase-js'
import { cacheLife, cacheTag } from 'next/cache'
import {
  EVENTS_PAGE_SIZE,
  PUBLIC_EVENT_COLUMNS,
  PUBLIC_EVENT_COLUMNS_BASE,
  dateRange,
  zonedToUtcIso,
  addDays,
  REGION_OR_FILTER,
  SEO_REGION_PROVINCES,
  isIndexableEvent,
  type EventFilters,
  type PublicEvent,
} from '@/lib/events'
import { CASH_EVENT_COLUMNS, type CashOptions, type TicketType } from '@/lib/tickets'

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export interface EventsPage {
  events: PublicEvent[]
  total: number
  page: number
  pages: number
  error?: boolean
}

/** Страница афиши. today — дата YYYY-MM-DD по Мадриду (входит в ключ кеша). */
export async function getPublicEvents(f: EventFilters, today: string): Promise<EventsPage> {
  cacheLife('minutes')
  cacheTag('events')
  const supabase = client()
  if (!supabase) return { events: [], total: 0, page: 1, pages: 0, error: true }
  const range = dateRange(f, today)
  const fromIso = zonedToUtcIso(range.from, '00:00') as string
  const toIso = range.to ? (zonedToUtcIso(addDays(range.to, 1), '00:00') as string) : null
  const from = (f.page - 1) * EVENTS_PAGE_SIZE
  // Пока supabase/tickets.sql не запущен, колонок билетов нет: читаем без них
  const run = async (columns: string) => {
    let q = supabase
      .from('events')
      .select(columns, { count: 'exact' })
      .eq('moderation_status', 'approved')
      .eq('archived', false)
      .neq('event_status', 'cancelled')
      .or(REGION_OR_FILTER)
      .gte('visible_until', fromIso)
    if (toIso) q = q.lt('starts_at', toIso)
    if (f.q) q = q.ilike('title', `%${f.q}%`)
    if (f.city) q = q.eq('city', f.city)
    else if (f.province) q = q.eq('province', f.province)
    if (f.category) q = q.eq('category', f.category)
    if (f.price === 'free') q = q.eq('is_free', true)
    if (f.price === 'paid') q = q.eq('is_free', false)
    return q
      .order('starts_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + EVENTS_PAGE_SIZE - 1)
  }
  try {
    let { data, count, error } = await run(PUBLIC_EVENT_COLUMNS)
    if (error) ({ data, count, error } = await run(PUBLIC_EVENT_COLUMNS_BASE))
    if (error) return { events: [], total: 0, page: f.page, pages: 0, error: true }
    const total = count || 0
    return { events: (data || []) as unknown as PublicEvent[], total, page: f.page, pages: Math.ceil(total / EVENTS_PAGE_SIZE) }
  } catch {
    return { events: [], total: 0, page: f.page, pages: 0, error: true }
  }
}

/** Одно мероприятие по адресу страницы. null — не найдено или не одобрено. */
export async function getPublicEvent(slug: string): Promise<PublicEvent | null> {
  cacheLife('minutes')
  cacheTag('events')
  const supabase = client()
  if (!supabase || !/^[a-z0-9-]{1,80}$/.test(slug)) return null
  try {
    const one = (columns: string) => supabase.from('events').select(columns).eq('slug', slug).eq('moderation_status', 'approved').maybeSingle()
    let { data, error } = await one(PUBLIC_EVENT_COLUMNS)
    if (error) ({ data, error } = await one(PUBLIC_EVENT_COLUMNS_BASE))
    return (data as unknown as PublicEvent) || null
  } catch {
    return null
  }
}

/** Ещё мероприятия в этом городе (для страницы события). */
export async function getMoreEvents(city: string | null, excludeId: string, today: string): Promise<PublicEvent[]> {
  cacheLife('minutes')
  cacheTag('events')
  const supabase = client()
  if (!supabase || !city) return []
  const { data } = await supabase
    .from('events')
    .select(PUBLIC_EVENT_COLUMNS_BASE)
    .eq('moderation_status', 'approved')
    .eq('archived', false)
      .neq('event_status', 'cancelled')
      .or(REGION_OR_FILTER)
    .eq('city', city)
    .neq('id', excludeId)
    .gte('visible_until', zonedToUtcIso(today, '00:00') as string)
    .order('starts_at')
    .limit(3)
  return (data || []) as unknown as PublicEvent[]
}

/** Для карты сайта: ближайшие одобренные мероприятия, которые можно индексировать
 * (регион Коста-Бланка/Валенсия/Мурсия, не прошедшие, с собственным описанием). */
export async function getSitemapEvents(): Promise<{ slug: string; updated_at: string }[]> {
  cacheLife('hours')
  cacheTag('events')
  const supabase = client()
  if (!supabase) return []
  const { data } = await supabase
    .from('events')
    .select('slug, updated_at, starts_at, ends_at, archived, event_status, province, city, origin, summary_ru')
    .eq('moderation_status', 'approved')
    .eq('archived', false)
    .neq('event_status', 'cancelled')
      .or(REGION_OR_FILTER)
    .in('province', SEO_REGION_PROVINCES)
    .gte('visible_until', new Date().toISOString())
    .order('starts_at')
    .limit(2000)
  return ((data || []) as unknown as PublicEvent[])
    .filter((e) => isIndexableEvent(e))
    .map((e) => ({ slug: e.slug, updated_at: e.updated_at }))
}

/** События, которые организует AZUKITA (золотой блок наверху афиши). */
export async function getAzukitaEvents(today: string, city?: string | null): Promise<PublicEvent[]> {
  cacheLife('minutes')
  cacheTag('events')
  const supabase = client()
  if (!supabase) return []
  try {
    let q = supabase
      .from('events')
      .select(PUBLIC_EVENT_COLUMNS)
      .eq('moderation_status', 'approved')
      .eq('archived', false)
      .eq('organized_by_azukita', true)
      .neq('event_status', 'cancelled')
      .gte('visible_until', zonedToUtcIso(today, '00:00') as string)
    if (city) q = q.eq('city', city)
    const { data, error } = await q.order('starts_at').limit(8)
    if (error) return []
    return (data || []) as unknown as PublicEvent[]
  } catch {
    return []
  }
}

/** Типы билетов мероприятия (цены; живой остаток — через /api/tickets/availability). */
export async function getTicketTypes(eventId: string): Promise<TicketType[]> {
  cacheLife('minutes')
  cacheTag('events')
  const supabase = client()
  if (!supabase) return []
  const { data, error } = await supabase
    .from('ticket_types')
    .select('id, event_id, name, description, price_cents, capacity, taken, seats, sort, active')
    .eq('event_id', eventId)
    .eq('active', true)
    .order('sort')
    .order('price_cents')
  if (error) return []
  return (data || []) as TicketType[]
}

/** Оплата на кассе для мероприятия (null — выключена или SQL ещё не запущен). */
export async function getCashOptions(eventId: string): Promise<CashOptions | null> {
  cacheLife('minutes')
  cacheTag('events')
  const supabase = client()
  if (!supabase) return null
  const { data, error } = await supabase.from('events').select(CASH_EVENT_COLUMNS).eq('id', eventId).maybeSingle()
  if (error || !data) return null
  const c = data as unknown as CashOptions
  return c.cash_enabled ? c : null
}
