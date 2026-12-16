// Импорт мероприятий из внешних источников. Запускается только в фоне:
// по расписанию (Vercel Cron, раз в сутки) или кнопкой в админке. Открытие публичной афиши импорт НЕ запускает.
//
// Ограничения: один источник за раз, общий лимит событий за запуск, лимит времени (~45 секунд),
// ограничение размера ответа и числа запросов внутри адаптеров.

import type { SupabaseClient } from '@supabase/supabase-js'
import { CATEGORY_VALUES, type EventCategory, isSeoRegion } from '@/lib/events'
import { ADAPTERS, type ImportedEvent, type SourceRow } from './adapters'
import { dedupeKey } from './text'
import { featuredSource } from './smartSources'
import { enqueuePublish } from './telegram'
import { translatePendingEvents } from './translate'

export interface EventSettings {
  import_enabled: boolean
  tg_autopublish: boolean
  tg_daily_limit: number
  max_import_per_run: number
  days_ahead: number
  cities: string[]
  categories: string[]
  ai_enabled: boolean
  ai_monthly_budget_eur: number
  ai_daily_request_limit: number
}

export const DEFAULT_SETTINGS: EventSettings = {
  import_enabled: true,
  tg_autopublish: false,
  tg_daily_limit: 10,
  max_import_per_run: 300,
  days_ahead: 60,
  cities: ['Torrevieja', 'Alicante', 'Benidorm', 'Valencia', 'Murcia', 'Málaga', 'Marbella', 'Madrid', 'Barcelona'],
  categories: [...CATEGORY_VALUES],
  ai_enabled: false,
  ai_monthly_budget_eur: 0,
  ai_daily_request_limit: 0,
}

export async function loadSettings(db: SupabaseClient): Promise<EventSettings> {
  const { data } = await db.from('event_settings').select('*').eq('id', true).maybeSingle()
  return { ...DEFAULT_SETTINGS, ...(data || {}) }
}

export interface ImportSummary {
  source: string
  status: 'ok' | 'error' | 'skipped'
  found: number
  created: number
  updated: number
  duplicates: number
  skipped: number
  error?: string
}

const TIME_BUDGET_MS = 45_000
const shortError = (e: unknown) =>
  String(e instanceof Error ? e.message : e)
    .replace(/apikey=[^&\s]+/gi, 'apikey=***')
    .slice(0, 300)

export async function runImport(
  db: SupabaseClient,
  opts: { trigger: 'cron' | 'manual'; sourceId?: string }
): Promise<{ ok: boolean; reason?: string; results: ImportSummary[] }> {
  const settings = await loadSettings(db)
  if (opts.trigger === 'cron' && !settings.import_enabled) return { ok: true, reason: 'import_disabled', results: [] }

  const [{ data: domains }, sourcesRes] = await Promise.all([
    db.from('event_allowed_domains').select('domain'),
    opts.sourceId
      ? db.from('event_sources').select('*').eq('id', opts.sourceId)
      : db.from('event_sources').select('*').eq('enabled', true).order('last_run_at', { ascending: true, nullsFirst: true }).order('created_at'),
  ])
  if (sourcesRes.error) return { ok: false, reason: 'sql_missing', results: [] }
  const allowed = (domains || []).map((d) => String(d.domain).toLowerCase())
  const sources = (sourcesRes.data || []) as SourceRow[]
  // A zero budget / disabled AI must never make automatic paid requests.
  const autoTranslate = settings.ai_enabled && Number(settings.ai_monthly_budget_eur) > 0 && settings.ai_daily_request_limit > 0 && Boolean(process.env.GEMINI_API_KEY)
  const deadline = Date.now() + TIME_BUDGET_MS - (autoTranslate ? 22000 : 0)
  let budget = settings.max_import_per_run
  const results: ImportSummary[] = []

  for (const source of sources) {
    if (Date.now() > deadline - 5000 || budget <= 0) {
      results.push({ source: source.name, status: 'skipped', found: 0, created: 0, updated: 0, duplicates: 0, skipped: 0, error: 'Не хватило времени или лимита — продолжим в следующий раз' })
      continue
    }
    const adapter = ADAPTERS[source.kind]
    const { data: run } = await db
      .from('event_import_runs')
      .insert({ trigger: opts.trigger, source_id: source.id, source_name: source.name })
      .select('id')
      .single()
    const summary: ImportSummary = { source: source.name, status: 'ok', found: 0, created: 0, updated: 0, duplicates: 0, skipped: 0 }
    try {
      if (!adapter) throw new Error('Неизвестный тип источника')
      const items = await adapter(source, {
        allowedDomains: allowed,
        cities: settings.cities.slice(0, 30),
        // Touring schedules announce dates much earlier than a local weekly agenda.
        daysAhead: featuredSource(source.url) ? Math.max(180, settings.days_ahead) : settings.days_ahead,
        limit: Math.min(source.max_events, budget),
        deadline: deadline - 5000,
      })
      const allowedCats = new Set(settings.categories)
      // Только Коста-Бланка и Валенсия: события других регионов не сохраняем
      const filtered = items.filter((i) => allowedCats.has(i.category) && isSeoRegion(i.province, i.city))
      summary.found = items.length
      summary.skipped += items.length - filtered.length
      const saved = await saveImported(db, source, filtered)
      summary.created = saved.created
      summary.updated = saved.updated
      summary.duplicates = saved.duplicates
      summary.skipped += saved.skipped
      budget -= items.length
    } catch (e) {
      summary.status = 'error'
      summary.error = shortError(e)
    }
    results.push(summary)
    const finished = new Date().toISOString()
    await Promise.all([
      run?.id
        ? db
            .from('event_import_runs')
            .update({
              finished_at: finished,
              status: summary.status,
              found: summary.found,
              created: summary.created,
              updated: summary.updated,
              duplicates: summary.duplicates,
              skipped: summary.skipped,
              error: summary.error || null,
            })
            .eq('id', run.id)
        : Promise.resolve(),
      db
        .from('event_sources')
        .update({
          last_run_at: finished,
          last_status: summary.status,
          last_error: summary.error || null,
          last_found: summary.found,
          last_new: summary.created,
        })
        .eq('id', source.id),
    ])
  }
  if (autoTranslate) {
    try { await translatePendingEvents(db, allowed) } catch { console.warn('Event translation postponed') }
  }
  return { ok: true, results }
}

type Existing = {
  id: string
  external_id: string
  starts_at: string
  ends_at: string | null
  event_status: string
  moderation_status: string
  admin_edited: boolean
  tg_message_id: number | null
  price_min: number | null
  ticket_url: string | null
  summary_ru: string | null
}

const TEXT_FIELDS = ['title', 'original_title', 'source_excerpt', 'category', 'venue_name', 'address', 'image_url', 'image_credit'] as const

async function saveImported(db: SupabaseClient, source: SourceRow, items: ImportedEvent[]) {
  const res = { created: 0, updated: 0, duplicates: 0, skipped: 0 }
  if (items.length === 0) return res
  const now = new Date().toISOString()

  // Убираем дубли внутри одной выдачи
  const byExt = new Map<string, ImportedEvent>()
  for (const i of items) if (!byExt.has(i.external_id)) byExt.set(i.external_id, i)
  const unique = [...byExt.values()]

  // Что уже есть в базе из этого источника
  const existing = new Map<string, Existing>()
  for (let i = 0; i < unique.length; i += 100) {
    const ids = unique.slice(i, i + 100).map((x) => x.external_id)
    const { data } = await db
      .from('events')
      .select('id, external_id, starts_at, ends_at, event_status, moderation_status, admin_edited, tg_message_id, price_min, ticket_url, summary_ru')
      .eq('source_id', source.id)
      .in('external_id', ids)
    for (const row of (data || []) as Existing[]) existing.set(row.external_id, row)
  }

  const toInsert: Record<string, unknown>[] = []
  const unchangedIds: string[] = []
  for (const item of unique) {
    const ex = existing.get(item.external_id)
    if (!ex) continue
    const dateChanged = new Date(ex.starts_at).getTime() !== new Date(item.starts_at).getTime() ||
      (ex.ends_at ? new Date(ex.ends_at).getTime() : 0) !== (item.ends_at ? new Date(item.ends_at).getTime() : 0)
    const statusChanged = ex.event_status !== item.event_status
    // Отменённое вручную не «воскрешаем» автоматически
    const nextStatus = ex.event_status === 'cancelled' && item.event_status === 'scheduled' ? 'cancelled' : item.event_status
    const enrich = !ex.admin_edited && ((ex.price_min == null && item.price_min != null) || (!ex.ticket_url && item.ticket_url) || (!ex.summary_ru && item.summary_ru))
    if (!dateChanged && !statusChanged && !enrich) {
      unchangedIds.push(ex.id)
      continue
    }
    const patch: Record<string, unknown> = {
      starts_at: item.starts_at,
      ends_at: item.ends_at,
      time_unknown: item.time_unknown,
      event_status: dateChanged && nextStatus === 'scheduled' && ex.moderation_status === 'approved' ? 'rescheduled' : nextStatus,
      price_min: item.price_min,
      price_max: item.price_max,
      is_free: item.is_free,
      ticket_url: item.ticket_url,
      last_checked_at: now,
    }
    if (!ex.admin_edited) {
      for (const f of TEXT_FIELDS) {
        if (f === 'title' && ex.summary_ru && !ex.summary_ru.includes('Подробности программы уточняйте по ссылке на источник.')) continue
        patch[f] = item[f]
      }
      if (!ex.summary_ru && item.summary_ru) patch.summary_ru = item.summary_ru
      if (item.price_min == null && ex.price_min != null) delete patch.price_min
      if (!item.ticket_url && ex.ticket_url) delete patch.ticket_url
    } else {
      for (const f of ['price_min', 'price_max', 'is_free', 'ticket_url']) delete patch[f]
    }
    const { error } = await db.from('events').update(patch).eq('id', ex.id)
    if (!error) {
      res.updated++
      if (ex.tg_message_id && ex.moderation_status === 'approved') await enqueuePublish(db, ex.id, 'edit')
    }
  }
  for (let i = 0; i < unchangedIds.length; i += 200) {
    await db.from('events').update({ last_checked_at: now }).in('id', unchangedIds.slice(i, i + 200))
  }

  // Новые: проверяем дубли по названию + городу + площадке + дате (в т.ч. из других источников)
  const fresh = unique.filter((i) => !existing.has(i.external_id))
  const keys = fresh.map((i) => dedupeKey(i.original_title || i.title, i.city, i.venue_name, i.starts_at))
  const knownKeys = new Set<string>()
  for (let i = 0; i < keys.length; i += 100) {
    const { data } = await db.from('events').select('dedupe_key').in('dedupe_key', keys.slice(i, i + 100))
    for (const r of data || []) knownKeys.add(r.dedupe_key as string)
  }
  fresh.forEach((item, idx) => {
    const key = keys[idx]
    if (knownKeys.has(key)) {
      res.duplicates++
      return
    }
    knownKeys.add(key)
    if (item.event_status === 'cancelled') { res.skipped++; return }
    toInsert.push({
      ...item,
      category: (CATEGORY_VALUES as string[]).includes(item.category) ? item.category : ('other' satisfies EventCategory),
      country: 'España',
      timezone: 'Europe/Madrid',
      origin: 'import',
      source_id: source.id,
      source_name: source.name,
      dedupe_key: key,
      moderation_status: 'draft',
      last_checked_at: now,
    })
  })

  for (let i = 0; i < toInsert.length; i += 50) {
    const chunk = toInsert.slice(i, i + 50)
    const { error } = await db.from('events').insert(chunk)
    if (!error) {
      res.created += chunk.length
      continue
    }
    // В пачке есть проблемная запись — сохраняем по одной
    for (const row of chunk) {
      const { error: e1 } = await db.from('events').insert(row)
      if (e1) {
        if (e1.code === '23505') res.duplicates++
        else res.skipped++
      } else res.created++
    }
  }
  return res
}

/** Архив прошедших мероприятий и уборка старых черновиков/журналов (раз в сутки). */
export async function archiveAndCleanup(db: SupabaseClient) {
  const now = Date.now()
  const iso = (ms: number) => new Date(ms).toISOString()
  const [archived, removed] = await Promise.all([
    db
      .from('events')
      .update({ archived: true })
      .eq('archived', false)
      .lt('visible_until', iso(now - 6 * 3600_000))
      .select('id'),
    db
      .from('events')
      .delete()
      .in('moderation_status', ['draft', 'rejected'])
      .lt('visible_until', iso(now - 7 * 86400_000))
      .select('id'),
    db.from('event_import_runs').delete().lt('started_at', iso(now - 90 * 86400_000)),
    db.from('event_publish_queue').delete().in('status', ['done', 'cancelled']).lt('created_at', iso(now - 30 * 86400_000)),
  ])
  return { archived: archived.data?.length || 0, removed: removed.data?.length || 0 }
}

