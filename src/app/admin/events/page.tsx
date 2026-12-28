'use client'

// Админка → «Афиша / Импорт мероприятий». Все действия идут через /api/admin/events,
// где сервер заново проверяет, что пользователь — администратор.
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useCurrentUser } from '@/lib/useCurrentUser'
import type { Preparation } from '@/lib/eventEditorial'
import {
  CATEGORY_VALUES,
  EVENT_CATEGORIES,
  EVENT_CITIES,
  EVENT_STATUS_LABELS,
  MODERATION_LABELS,
  SOURCE_KIND_LABELS,
  categoryInfo,
  cityRu,
  eventPath,
  formatEventPrice,
  formatEventWhen,
  localDate,
  type EventStatus,
  type ModerationStatus,
  type SourceKind,
} from '@/lib/events'
import Icon from '@/components/ui/Icon'

type Tab = 'moderation' | 'approved' | 'hidden' | 'sources' | 'settings' | 'stats'

interface AdminEvent {
  id: string
  relevance?: { score: number; reasons: string[] }
  preparation?: Preparation
  created_at?: string | null
  slug: string
  title: string
  original_title: string | null
  summary_ru: string | null
  source_excerpt: string | null
  language: string | null
  category: string
  province: string | null
  city: string | null
  venue_name: string | null
  address: string | null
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
  source_url: string | null
  ticket_url: string | null
  organizer_name: string | null
  origin: 'import' | 'organizer' | 'admin'
  source_name: string | null
  moderation_status: ModerationStatus
  moderation_note: string | null
  event_status: EventStatus
  admin_edited: boolean
  archived: boolean
  last_checked_at: string | null
  tg_status: 'none' | 'queued' | 'sent' | 'failed' | 'skipped'
  tg_message_id: number | null
  tg_posted_at: string | null
  tg_error: string | null
}

interface Source {
  id: string
  name: string
  kind: SourceKind
  url: string | null
  enabled: boolean
  default_city: string | null
  default_province: string | null
  default_category: string | null
  max_events: number
  notes: string | null
  last_run_at: string | null
  last_status: string | null
  last_error: string | null
  last_found: number | null
  last_new: number | null
}

interface Meta {
  settings: {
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
  sources: Source[]
  domains: { domain: string; note: string | null }[]
  runs: { id: string; trigger: string; source_name: string | null; started_at: string; status: string; found: number; created: number; updated: number; duplicates: number; skipped: number; error: string | null }[]
  failed: { id: number; event_id: string; action: string; attempts: number; last_error: string | null; created_at: string }[]
  stats: { draft: number; pending: number; approved: number; upcoming: number; tgToday: number; tg7: number; queuePending: number }
  telegram: { configured: boolean; test: boolean; chat: string | null }
  ticketmasterKey: boolean
  cronSecret: boolean
}

const btn = 'px-3 py-1.5 text-xs rounded-xl transition whitespace-nowrap disabled:opacity-40'
const input =
  'w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50'
const label = 'block text-[10px] uppercase tracking-widest text-zinc-500 mb-1'
const TG_LABEL: Record<AdminEvent['tg_status'], string> = {
  none: '—',
  queued: '⏳ в очереди',
  sent: '✅ в канале',
  failed: '⚠️ ошибка',
  skipped: 'не публикуем',
}
const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ru-RU', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')

async function api<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string }> {
  const res = await fetch('/api/admin/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return res.json().catch(() => ({ error: 'Сервер не ответил' }))
}

export default function AdminEventsPage() {
  const { loading, user } = useCurrentUser()
  const [tab, setTab] = useState<Tab>('moderation')
  const [meta, setMeta] = useState<Meta | null>(null)
  const [events, setEvents] = useState<AdminEvent[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [origin, setOrigin] = useState('')
  const [city, setCity] = useState('')
  const [category, setCategory] = useState('')
  const [added, setAdded] = useState('')
  const [sort, setSort] = useState<'priority' | 'date'>('priority')
  const [priorityLimited, setPriorityLimited] = useState(false)
  const requestVersion = useRef(0)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<AdminEvent | 'new' | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const loadMeta = useCallback(async () => {
    const res = await fetch('/api/admin/events?section=meta')
    const json = await res.json().catch(() => null)
    if (!res.ok) {
      setError(json?.error === 'sql_missing' ? 'Таблиц афиши ещё нет: запустите supabase/events-afisha.sql в Supabase SQL Editor.' : 'Не удалось загрузить настройки афиши')
      return
    }
    setMeta(json)
  }, [])

  const loadEvents = useCallback(async () => {
    if (tab !== 'moderation' && tab !== 'approved' && tab !== 'hidden') return
    const version = ++requestVersion.current
    const p = new URLSearchParams({ view: tab, page: String(page) })
    if (city) p.set('city', city)
    if (q.trim()) p.set('q', q.trim())
    if (origin) p.set('origin', origin)
    if (category) p.set('category', category)
    if (added) p.set('added', added)
    if (tab === 'moderation') p.set('sort', sort)
    const res = await fetch(`/api/admin/events?${p}`)
    const json = await res.json().catch(() => null)
    if (!res.ok || version !== requestVersion.current) return
    setEvents(json.events || [])
    setTotal(json.total || 0)
    setPriorityLimited(Boolean(json.priorityLimited))
    setSelected(new Set())
  }, [tab, page, q, origin, city, category, added, sort])

  useEffect(() => {
    if (user?.is_admin) void Promise.resolve().then(loadMeta)
  }, [user, loadMeta])
  useEffect(() => {
    if (user?.is_admin) void Promise.resolve().then(loadEvents)
  }, [user, loadEvents])

  if (loading) return <Center text="Загрузка..." />
  if (!user?.is_admin) return <Center text="Только для администратора" />

  const run = async (key: string, body: Record<string, unknown>, ok: (r: Record<string, unknown>) => string) => {
    setBusy(key)
    setError('')
    setMessage('')
    const r = await api(body).catch(() => ({ error: 'Ошибка соединения. Попробуйте ещё раз.' } as Record<string, unknown>))
    setBusy(null)
    if (r.error) return setError(String(r.error))
    setMessage(ok(r))
    await Promise.all([loadEvents(), loadMeta()])
  }
  const sel = [...selected]
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const startImport = async (sourceId?: string) => {
    setBusy('import')
    setError('')
    setMessage('Ищем мероприятия… это может занять до минуты.')
    const res = await fetch('/api/admin/events/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sourceId }) })
    const json = await res.json().catch(() => null)
    setBusy(null)
    if (!res.ok || !json) return setError('Поиск не удался')
    const results = (json.results || []) as { source: string; status: string; found: number; created: number; duplicates: number; error?: string }[]
    if (!results.length) setMessage('Нет включённых источников. Включите их во вкладке «Источники».')
    else
      setMessage(
        results
          .map((r) => `${r.source}: ${r.status === 'error' ? `ошибка — ${r.error}` : `найдено ${r.found}, новых ${r.created}, дублей ${r.duplicates}`}`)
          .join(' · ')
      )
    await Promise.all([loadEvents(), loadMeta()])
  }

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: 'moderation', label: 'Найденные / на проверке', badge: meta ? meta.stats.draft + meta.stats.pending : undefined },
    { id: 'approved', label: 'Опубликованные', badge: meta?.stats.upcoming },
    { id: 'hidden', label: 'Скрытые и отклонённые' },
    { id: 'sources', label: 'Источники' },
    { id: 'settings', label: 'Настройки' },
    { id: 'stats', label: 'Статистика' },
  ]

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 px-4 py-6 md:p-12">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800 pb-6">
          <div>
            <h1 className="text-2xl font-light tracking-wide text-amber-100">Афиша / Импорт мероприятий</h1>
            <p className="text-xs text-zinc-500 mt-1">
              «Давай сходим?» · Telegram:{' '}
              {meta?.telegram.configured ? (meta.telegram.test ? 'тестовый чат (это не рабочий сайт)' : meta.telegram.chat) : 'не настроен'}
              {meta && ` · автопубликация ${meta.settings.tg_autopublish ? 'включена' : 'выключена'}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => startImport()} disabled={!!busy} className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
              {busy === 'import' ? 'Ищем…' : '🔎 Запустить поиск'}
            </button>
            <button onClick={() => setEditing('new')} className="px-5 py-2.5 border border-zinc-700 hover:border-zinc-500 rounded-full text-xs uppercase tracking-wider text-zinc-300">
              + Добавить вручную
            </button>
            <Link href="/admin/events/collections" className="px-5 py-2.5 border border-amber-400/40 rounded-full text-xs uppercase tracking-wider text-amber-200">Подборки</Link>
            <Link href="/events" target="_blank" className="px-5 py-2.5 border border-zinc-800 rounded-full text-xs uppercase tracking-wider text-zinc-400">
              Афиша ↗
            </Link>
            <Link href="/admin" className="px-5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-full text-xs uppercase tracking-wider text-zinc-300">
              ← Админка
            </Link>
          </div>
        </div>

        {error && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
        {message && <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</div>}

        <div className="flex gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id)
                setPage(1)
              }}
              className={`px-4 py-2 rounded-full text-xs whitespace-nowrap border ${tab === t.id ? 'bg-amber-500 border-amber-500 text-zinc-950 font-bold' : 'border-zinc-800 text-zinc-300'}`}
            >
              {t.label}
              {t.badge ? ` · ${t.badge}` : ''}
            </button>
          ))}
        </div>

        {(tab === 'moderation' || tab === 'approved' || tab === 'hidden') && (
          <section className="space-y-4">
            <div className="flex flex-col md:flex-row md:flex-wrap gap-2">
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setPage(1)
                }}
                placeholder="Поиск по названию"
                className={`${input} md:max-w-xs`}
              />
              <select aria-label="Город" value={city} onChange={(e) => { requestVersion.current++; setCity(e.target.value); setPage(1); setSelected(new Set()); setEvents([]); setTotal(0) }} className={`${input} md:max-w-[220px]`}>
                <option value="">Все города</option>
                {[...new Set(['Torrevieja', ...EVENT_CITIES.map(c => c.name), ...(meta?.settings.cities || []), ...(meta?.sources.map(s => s.default_city).filter((c): c is string => Boolean(c)) || [])])].map(c => <option key={c} value={c}>{cityRu(c)}</option>)}
              </select>
              <select value={origin} onChange={(e) => { setOrigin(e.target.value); setPage(1) }} className={`${input} md:max-w-[220px]`}>
                <option value="">Все источники</option>
                <option value="import">Найдено автоматически</option>
                <option value="organizer">От организаторов</option>
                <option value="admin">Добавлено вручную</option>
              </select>
              <select aria-label="Категория" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }} className={`${input} md:max-w-[200px]`}>
                <option value="">Все категории</option>
                {EVENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>)}
              </select>
              <select aria-label="Когда добавлено" value={added} onChange={(e) => { setAdded(e.target.value); setPage(1) }} className={`${input} md:max-w-[200px]`}>
                <option value="">Добавлены когда угодно</option>
                <option value="1">🆕 Новые за сутки</option>
                <option value="3">Новые за 3 дня</option>
                <option value="7">Новые за неделю</option>
              </select>
            </div>

            {tab === 'moderation' && <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Порядок модерации" value={sort} onChange={(e) => { setSort(e.target.value as 'priority' | 'date'); setPage(1); setSelected(new Set()) }} className={`${input} md:max-w-[260px]`}>
                <option value="priority">Рекомендуемые · по релевантности</option>
                <option value="date">Все · по дате / добавлению</option>
              </select>
              {sort === 'priority' && priorityLimited && <span className="text-xs text-amber-300">Оценены первые 1000 ближайших событий; уточните город или категорию.</span>}
              <button disabled={(!city && !sel.length) || !!busy || sel.length > 20} onClick={() => run('translate_city', { action: 'translate_city', city, ids: sel }, r => Number(r.translated) > 0 ? `Обработано: ${r.translated}` : 'Нет подходящих необработанных событий')} className={`${btn} border border-amber-500/40 text-amber-200`}>
                {busy === 'translate_city' ? 'Переводим…' : sel.length ? `Перевести выбранные (${sel.length})` : 'Перевести выбранный город (до 20)'}
              </button>
              <button disabled={!events.some(e=>selected.has(e.id) && Object.keys(e.preparation?.patch || {}).length>0) || !!busy || sel.length>30} onClick={() => run('prepare_drafts', { action: 'prepare_drafts', ids: sel }, r => `Подготовлено без ИИ: ${r.changed} · без изменений: ${r.unchanged}${r.failed ? ` · ошибок: ${r.failed}` : ''}`)} className={`${btn} border border-emerald-500/40 text-emerald-200`}>
                {busy === 'prepare_drafts' ? 'Подготавливаем…' : `Подготовить выбранные без ИИ${sel.length ? ` (${sel.length})` : ''}`}
              </button>
              {sel.length > 20 ? <span className="text-xs text-zinc-400">Перевод ИИ — до 20; подготовка без ИИ — до 30.</span> : !city && !sel.length && <span className="text-xs text-zinc-400">Выберите город или отметьте события</span>}
            </div>}
            {/* Массовые действия */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-2 text-zinc-400">
                <input
                  type="checkbox"
                  checked={events.length > 0 && selected.size === events.length}
                  onChange={(e) => setSelected(e.target.checked ? new Set(events.map((x) => x.id)) : new Set())}
                />
                Выбрать все ({selected.size})
              </label>
              {tab !== 'approved' && (
                <button disabled={!sel.length || !!busy} onClick={() => run('bulk', { action: 'approve', ids: sel }, (r) => `Одобрено: ${r.approved}${r.queued ? `, в очереди Telegram: ${r.queued}` : ''}`)} className={`${btn} bg-emerald-500 text-zinc-950 font-bold`}>
                  <Icon name="check" className="az-ii" /> Одобрить выбранные
                </button>
              )}
              {tab === 'moderation' && (
                <button disabled={!sel.length || !!busy} onClick={() => run('bulk', { action: 'reject', ids: sel }, () => 'Отклонено')} className={`${btn} border border-red-500/40 text-red-300`}>
                  Отклонить
                </button>
              )}
              {tab === 'approved' && (
                <>
                  <button disabled={!sel.length || !!busy} onClick={() => run('bulk', { action: 'publish', ids: sel }, (r) => `В очереди Telegram: ${r.queued}`)} className={`${btn} bg-sky-500 text-zinc-950 font-bold`}>
                    <Icon name="send" className="az-ii" /> В Telegram
                  </button>
                  <button disabled={!sel.length || !!busy} onClick={() => run('bulk', { action: 'hide', ids: sel }, () => 'Скрыто')} className={`${btn} border border-zinc-700 text-zinc-300`}>
                    Скрыть
                  </button>
                </>
              )}
              <button
                disabled={!sel.length || !!busy}
                onClick={() => confirm(`Удалить ${sel.length} мероприятий навсегда? Посты в Telegram тоже будут удалены.`) && run('bulk', { action: 'delete', ids: sel }, () => 'Удалено')}
                className={`${btn} border border-red-500/40 text-red-400`}
              >
                Удалить
              </button>
            </div>

            <div className="divide-y divide-zinc-800/70 rounded-3xl border border-zinc-800 bg-zinc-900/40">
              {city && <p className="text-xs text-zinc-400 px-4 pt-3">{cityRu(city)} · Найдено: {total}</p>}
              {events.length === 0 && <p className="p-6 text-sm text-zinc-500 text-center">Пусто</p>}
              {events.map((e) => (
                <div key={e.id} className="p-4 grid md:grid-cols-[auto_1fr_auto] gap-3 items-start">
                  <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} className="mt-1" />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-amber-100 font-medium">{e.title}</span>
                      {e.relevance && <span title={e.relevance.reasons.join(' · ')} className={`text-xs px-2 py-0.5 rounded-full border ${e.relevance.score >= 80 ? 'text-emerald-300 border-emerald-600/50' : e.relevance.score >= 60 ? 'text-amber-300 border-amber-600/50' : 'text-zinc-400 border-zinc-700'}`}>{e.relevance.score}/100</span>}
                      <span className="text-[10px] px-2 py-0.5 rounded-full border border-zinc-700 text-zinc-400">{categoryInfo(e.category).emoji} {categoryInfo(e.category).label}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full border border-zinc-700 text-zinc-400">{MODERATION_LABELS[e.moderation_status]}</span>
                      {isFresh(e.created_at) && <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">🆕 новое</span>}
                      {e.event_status !== 'scheduled' && <span className="text-[10px] px-2 py-0.5 rounded-full border border-red-500/40 text-red-300">{EVENT_STATUS_LABELS[e.event_status]}</span>}
                      {e.archived && <span className="text-[10px] text-zinc-500">в архиве</span>}
                    </div>
                    {e.origin === 'import' && e.preparation && <div className="space-y-1">
                      {(e.preparation.patch.title || e.preparation.patch.category) && <div className="text-xs text-emerald-300" title={e.preparation.classification.reason}>
                        Предложение: {e.preparation.patch.title || e.title}{e.preparation.patch.category ? ` · ${categoryInfo(e.preparation.patch.category).label}` : ''}
                      </div>}
                      <div className="flex flex-wrap gap-1 text-[10px]">
                        {e.preparation.issues.map(issue => <span key={issue} className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-amber-200">{issue}</span>)}
                        {e.preparation.cover === 'brand' && <span className="rounded border border-zinc-700 px-1.5 py-0.5 text-zinc-400">Фирменная обложка вместо постера</span>}
                      </div>
                    </div>}
                    <div className="text-xs text-zinc-400">
                      <Icon name="cal" className="az-ii" /> {formatEventWhen(e)} · <Icon name="pin" className="az-ii" /> {[cityRu(e.city), e.venue_name].filter(Boolean).join(', ') || 'город не указан'} · <Icon name="ticket" className="az-ii" /> {formatEventPrice(e)}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {e.origin === 'import' ? `Импорт: ${e.source_name || 'источник'}` : e.origin === 'organizer' ? 'От организатора' : 'Добавлено вручную'}
                      {e.source_url && (
                        <>
                          {' · '}
                          <a href={e.source_url} target="_blank" rel="noopener noreferrer nofollow" className="underline">источник ↗</a>
                        </>
                      )}
                      {' · '}Telegram: {TG_LABEL[e.tg_status]}
                      {e.tg_error && <span className="text-red-400"> ({e.tg_error})</span>}
                    </div>
                    {!e.summary_ru && e.source_excerpt && <p className="text-[11px] text-zinc-600 line-clamp-2">Из источника: {e.source_excerpt}</p>}
                    {e.origin === 'import' && <span className="text-xs text-zinc-400">{e.admin_edited ? '✏️ Проверено вручную' : e.summary_ru && !e.summary_ru.includes('Подробности программы уточняйте по ссылке на источник.') ? '✓ Описание обработано' : e.preparation && Object.keys(e.preparation.patch).length===0 ? '✓ Факты подготовлены · описание можно дополнить' : '○ Можно подготовить без ИИ'}</span>}
                    {e.summary_ru && <p className="text-xs text-zinc-400 line-clamp-2">{e.summary_ru}</p>}
                  </div>
                  <div className="flex flex-wrap md:flex-col gap-1.5">
                    <button onClick={() => setEditing(e)} className={`${btn} border border-zinc-700 text-zinc-200`}><Icon name="pen" className="az-ii" /> Изменить</button>
                    {e.moderation_status !== 'approved' && (
                      <button disabled={!!busy} onClick={() => run(e.id, { action: 'approve', ids: [e.id] }, (r) => `Опубликовано${r.queued ? ', пост в очереди Telegram' : ''}`)} className={`${btn} bg-emerald-500 text-zinc-950 font-bold`}>
                        <Icon name="check" className="az-ii" /> Одобрить
                      </button>
                    )}
                    {e.moderation_status === 'approved' && (
                      <>
                        <Link href={eventPath(e.slug)} target="_blank" className={`${btn} border border-zinc-700 text-zinc-300 text-center`}>Открыть ↗</Link>
                        {(e.tg_status === 'none' || e.tg_status === 'failed' || e.tg_status === 'skipped') && (
                          <button disabled={!!busy} onClick={() => run(e.id, { action: e.tg_status === 'failed' ? 'retry' : 'publish', ids: [e.id] }, () => 'Поставлено в очередь Telegram')} className={`${btn} border border-sky-500/40 text-sky-300`}>
                            {e.tg_status === 'failed' ? '↻ Повторить в Telegram' : '✈️ В Telegram'}
                          </button>
                        )}
                        {e.tg_status === 'queued' && (
                          <button disabled={!!busy} onClick={() => run(e.id, { action: 'skip_telegram', ids: [e.id] }, () => 'Убрано из очереди')} className={`${btn} border border-zinc-700 text-zinc-400`}>
                            Не публиковать
                          </button>
                        )}
                        <button disabled={!!busy} onClick={() => run(e.id, { action: 'hide', ids: [e.id] }, () => 'Скрыто')} className={`${btn} border border-zinc-700 text-zinc-400`}>Скрыть</button>
                      </>
                    )}
                    {e.moderation_status !== 'approved' && e.moderation_status !== 'rejected' && (
                      <button disabled={!!busy} onClick={() => run(e.id, { action: 'reject', ids: [e.id], note: prompt('Причина (увидит организатор, можно пусто)') || '' }, () => 'Отклонено')} className={`${btn} border border-red-500/40 text-red-300`}>
                        Отклонить
                      </button>
                    )}
                    {(e.moderation_status === 'hidden' || e.moderation_status === 'rejected') && (
                      <button disabled={!!busy} onClick={() => run(e.id, { action: 'to_moderation', ids: [e.id] }, () => 'Возвращено на проверку')} className={`${btn} border border-zinc-700 text-zinc-300`}>
                        Вернуть на проверку
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {total > 30 && (
              <div className="flex items-center justify-center gap-3 text-xs">
                <button disabled={page <= 1} onClick={() => setPage(page - 1)} className={`${btn} border border-zinc-700`}>←</button>
                <span className="text-zinc-500">{page} / {Math.ceil(total / 30)}</span>
                <button disabled={page >= Math.ceil(total / 30)} onClick={() => setPage(page + 1)} className={`${btn} border border-zinc-700`}>→</button>
              </div>
            )}
          </section>
        )}

        {tab === 'sources' && meta && <Sources meta={meta} busy={busy} run={run} startImport={startImport} />}
        {tab === 'settings' && meta && <Settings meta={meta} busy={busy} run={run} />}
        {tab === 'stats' && meta && <Stats meta={meta} busy={busy} run={run} />}

        {editing && (
          <EditDialog
            event={editing === 'new' ? null : editing}
            onClose={() => setEditing(null)}
            onSaved={async (msg) => {
              setEditing(null)
              setMessage(msg)
              await Promise.all([loadEvents(), loadMeta()])
            }}
          />
        )}
      </div>
    </main>
  )
}

type Run = (key: string, body: Record<string, unknown>, ok: (r: Record<string, unknown>) => string) => Promise<void>

function Sources({ meta, busy, run, startImport }: { meta: Meta; busy: string | null; run: Run; startImport: (id?: string) => Promise<void> }) {
  const empty = { id: '', name: '', kind: 'ics' as SourceKind, url: '', default_city: '', default_category: '', max_events: 100, enabled: false, notes: '' }
  const [form, setForm] = useState(empty)
  const [domain, setDomain] = useState('')
  return (
    <section className="space-y-6">
      {!meta.ticketmasterKey && (
        <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          Для Ticketmaster нужен бесплатный ключ: переменная TICKETMASTER_API_KEY на Vercel.
        </p>
      )}
      <div className="divide-y divide-zinc-800/70 rounded-3xl border border-zinc-800 bg-zinc-900/40">
        {meta.sources.map((s) => (
          <div key={s.id} className="p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between">
            <div className="min-w-0 space-y-1">
              <div className="text-sm text-amber-100">{s.name}</div>
              <div className="text-[11px] text-zinc-500 break-all">
                {SOURCE_KIND_LABELS[s.kind]}
                {s.url ? ` · ${s.url}` : ''}
                {s.default_city ? ` · город: ${cityRu(s.default_city)}` : ''}
              </div>
              <div className="text-[11px] text-zinc-500">
                Последний запуск: {dt(s.last_run_at)}
                {s.last_status && ` · ${s.last_status === 'ok' ? `найдено ${s.last_found ?? 0}, новых ${s.last_new ?? 0}` : `ошибка: ${s.last_error || ''}`}`}
              </div>
              {s.notes && <div className="text-[11px] text-zinc-600">{s.notes}</div>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button disabled={!!busy} onClick={() => run(s.id, { action: 'source_toggle', id: s.id, enabled: !s.enabled }, () => (s.enabled ? 'Источник выключен' : 'Источник включён'))} className={`${btn} ${s.enabled ? 'bg-emerald-500 text-zinc-950 font-bold' : 'border border-zinc-700 text-zinc-300'}`}>
                {s.enabled ? 'Включён' : 'Выключен'}
              </button>
              <button disabled={!!busy} onClick={() => startImport(s.id)} className={`${btn} border border-amber-500/40 text-amber-200`}>Проверить сейчас</button>
              <button onClick={() => setForm({ id: s.id, name: s.name, kind: s.kind, url: s.url || '', default_city: s.default_city || '', default_category: s.default_category || '', max_events: s.max_events, enabled: s.enabled, notes: s.notes || '' })} className={`${btn} border border-zinc-700 text-zinc-300`}>
                Изменить
              </button>
              <button disabled={!!busy} onClick={() => confirm('Удалить источник? Найденные мероприятия останутся.') && run(s.id, { action: 'source_delete', id: s.id }, () => 'Источник удалён')} className={`${btn} border border-red-500/40 text-red-400`}>
                Удалить
              </button>
            </div>
          </div>
        ))}
      </div>

      <form
        className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 grid md:grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void run('source', { action: 'source_save', source: { ...form, id: form.id || undefined } }, () => 'Источник сохранён').then(() => setForm(empty))
        }}
      >
        <h3 className="md:col-span-2 text-sm uppercase tracking-[0.2em] text-amber-400">{form.id ? 'Изменить источник' : 'Новый источник'}</h3>
        <div>
          <label className={label}>Название</label>
          <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Например, Ayuntamiento de Torrevieja — agenda" />
        </div>
        <div>
          <label className={label}>Тип</label>
          <select className={input} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as SourceKind })}>
            {(Object.keys(SOURCE_KIND_LABELS) as SourceKind[]).map((k) => (
              <option key={k} value={k}>{SOURCE_KIND_LABELS[k]}</option>
            ))}
          </select>
        </div>
        {form.kind !== 'ticketmaster' && (
          <div className="md:col-span-2">
            <label className={label}>Адрес (https, домен должен быть в списке разрешённых ниже)</label>
            <input className={input} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…" />
          </div>
        )}
        <div>
          <label className={label}>Город по умолчанию</label>
          <input className={input} list="admin-cities" value={form.default_city} onChange={(e) => setForm({ ...form, default_city: e.target.value })} />
          <datalist id="admin-cities">{EVENT_CITIES.map((c) => <option key={c.name} value={c.name}>{c.ru}</option>)}</datalist>
        </div>
        <div>
          <label className={label}>Категория по умолчанию</label>
          <select className={input} value={form.default_category} onChange={(e) => setForm({ ...form, default_category: e.target.value })}>
            <option value="">Определять автоматически</option>
            {EVENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label className={label}>Максимум событий за запуск</label>
          <input type="number" min={1} max={300} className={input} value={form.max_events} onChange={(e) => setForm({ ...form, max_events: Number(e.target.value) })} />
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-300 self-end pb-2">
          <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Включён (участвует в ежедневном поиске)
        </label>
        <div className="md:col-span-2 flex gap-2">
          <button disabled={busy === 'source'} className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">Сохранить</button>
          {form.id && <button type="button" onClick={() => setForm(empty)} className="px-6 py-2.5 border border-zinc-700 rounded-full text-xs text-zinc-300">Отмена</button>}
        </div>
        <p className="md:col-span-2 text-[11px] text-zinc-600 leading-relaxed">
          Добавляйте только официальные источники, которые разрешают использование данных (открытые данные, RSS, календари, страницы
          с разметкой событий). Сайт берёт из них только факты: название, дату, место, цену и ссылку. Тексты из источников не выполняются как команды.
        </p>
      </form>

      <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-3">
        <h3 className="text-sm uppercase tracking-[0.2em] text-amber-400">Разрешённые домены</h3>
        <p className="text-[11px] text-zinc-500">Сайт скачивает данные только с этих доменов (и их поддоменов), только по https и не во внутреннюю сеть.</p>
        <div className="flex flex-wrap gap-2">
          {meta.domains.map((d) => (
            <span key={d.domain} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-zinc-700 text-xs text-zinc-300" title={d.note || ''}>
              {d.domain}
              <button onClick={() => confirm(`Убрать ${d.domain}?`) && run(d.domain, { action: 'domain_delete', domain: d.domain }, () => 'Домен убран')} className="text-red-400">×</button>
            </span>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void run('domain', { action: 'domain_add', domain }, () => 'Домен добавлен').then(() => setDomain(''))
          }}
        >
          <input className={`${input} max-w-xs`} value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="torrevieja.es" />
          <button className="px-5 py-2 border border-amber-500/40 text-amber-200 rounded-full text-xs">Добавить</button>
        </form>
      </div>
    </section>
  )
}

function Settings({ meta, busy, run }: { meta: Meta; busy: string | null; run: Run }) {
  const [s, setS] = useState(meta.settings)
  const [cities, setCities] = useState(meta.settings.cities.join(', '))
  return (
    <form
      className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 md:p-7 space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        void run('settings', { action: 'settings', settings: { ...s, cities: cities.split(',').map((c) => c.trim()).filter(Boolean) } }, () => 'Настройки сохранены')
      }}
    >
      <div className="grid md:grid-cols-2 gap-4">
        <label className="flex items-start gap-3 text-sm text-zinc-200">
          <input type="checkbox" className="mt-1" checked={s.import_enabled} onChange={(e) => setS({ ...s, import_enabled: e.target.checked })} />
          <span>Ежедневный автоматический поиск<br /><span className="text-xs text-zinc-500">Раз в сутки утром. Найденное — черновики, без одобрения на сайте не видны.</span></span>
        </label>
        <label className="flex items-start gap-3 text-sm text-zinc-200">
          <input type="checkbox" className="mt-1" checked={s.tg_autopublish} onChange={(e) => setS({ ...s, tg_autopublish: e.target.checked })} />
          <span>Автопубликация в Telegram после одобрения<br /><span className="text-xs text-zinc-500">{meta.telegram.configured ? (meta.telegram.test ? 'Здесь посты уходят в тестовый чат.' : `Канал: ${meta.telegram.chat}`) : 'Канал пока не настроен — посты не отправляются.'}</span></span>
        </label>
        <div>
          <label className={label}>Максимум постов в Telegram в сутки</label>
          <input type="number" min={0} max={50} className={input} value={s.tg_daily_limit} onChange={(e) => setS({ ...s, tg_daily_limit: Number(e.target.value) })} />
        </div>
        <div>
          <label className={label}>Максимум событий за один поиск</label>
          <input type="number" min={1} max={1000} className={input} value={s.max_import_per_run} onChange={(e) => setS({ ...s, max_import_per_run: Number(e.target.value) })} />
        </div>
        <div>
          <label className={label}>Искать на сколько дней вперёд</label>
          <input type="number" min={1} max={365} className={input} value={s.days_ahead} onChange={(e) => setS({ ...s, days_ahead: Number(e.target.value) })} />
        </div>
        <div>
          <label className={label}>Города для поиска (через запятую, по-испански)</label>
          <input className={input} value={cities} onChange={(e) => setCities(e.target.value)} />
        </div>
      </div>
      <div>
        <label className={label}>Какие категории импортировать</label>
        <div className="flex flex-wrap gap-2">
          {EVENT_CATEGORIES.map((c) => {
            const on = s.categories.includes(c.value)
            return (
              <button
                type="button"
                key={c.value}
                onClick={() => setS({ ...s, categories: on ? s.categories.filter((x) => x !== c.value) : [...s.categories, c.value].filter((x) => (CATEGORY_VALUES as string[]).includes(x)) })}
                className={`px-3 py-1.5 rounded-full text-xs border ${on ? 'bg-amber-500/20 border-amber-500/60 text-amber-100' : 'border-zinc-800 text-zinc-500'}`}
              >
                {c.emoji} {c.label}
              </button>
            )
          })}
        </div>
      </div>
      <div className="rounded-2xl border border-zinc-800 p-4 space-y-3">
        <div className="text-xs text-zinc-400">
          <b className="text-zinc-200">Платный ИИ (на будущее)</b> — перевод и описания на русском, поиск дополнительных событий. Сейчас не подключён и ничего не стоит.
          Включать только после решения о бюджете.
        </div>
        <div className="grid md:grid-cols-3 gap-3">
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input type="checkbox" checked={s.ai_enabled} onChange={(e) => setS({ ...s, ai_enabled: e.target.checked })} /> Разрешить ИИ
          </label>
          <div>
            <label className={label}>Бюджет в месяц, €</label>
            <input type="number" min={0} className={input} value={s.ai_monthly_budget_eur} onChange={(e) => setS({ ...s, ai_monthly_budget_eur: Number(e.target.value) })} />
          </div>
          <div>
            <label className={label}>Запросов в сутки, не больше</label>
            <input type="number" min={0} className={input} value={s.ai_daily_request_limit} onChange={(e) => setS({ ...s, ai_daily_request_limit: Number(e.target.value) })} />
          </div>
        </div>
      </div>
      <button disabled={busy === 'settings'} className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">Сохранить настройки</button>
    </form>
  )
}

function Stats({ meta, busy, run }: { meta: Meta; busy: string | null; run: Run }) {
  const tiles = [
    ['Черновики импорта', meta.stats.draft],
    ['От организаторов', meta.stats.pending],
    ['Опубликовано (актуальные)', meta.stats.upcoming],
    ['Опубликовано всего', meta.stats.approved],
    ['Постов в Telegram сегодня', `${meta.stats.tgToday} / ${meta.settings.tg_daily_limit}`],
    ['Постов за 7 дней', meta.stats.tg7],
    ['В очереди Telegram', meta.stats.queuePending],
  ]
  return (
    <section className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map(([k, v]) => (
          <div key={String(k)} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
            <div className="text-2xl font-light text-amber-100">{v}</div>
            <div className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">{k}</div>
          </div>
        ))}
      </div>
      {!meta.cronSecret && (
        <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          Не задан CRON_SECRET на Vercel — ежедневный автоматический поиск не запустится (ручной поиск работает).
        </p>
      )}
      <div className="flex gap-2">
        <button disabled={!!busy} onClick={() => run('queue', { action: 'run_queue' }, (r) => {
          const rep = r.report as { posted: number; edited: number; failed: number; deferred: number; reason?: string }
          return rep.reason === 'not_configured' ? 'Telegram не настроен на этом сайте' : `Отправлено: ${rep.posted}, обновлено: ${rep.edited}, ошибок: ${rep.failed}, отложено до завтра: ${rep.deferred}`
        })} className="px-5 py-2.5 border border-sky-500/40 text-sky-300 rounded-full text-xs uppercase tracking-wider">
          Отправить очередь Telegram сейчас
        </button>
      </div>

      {meta.failed.length > 0 && (
        <div className="rounded-3xl border border-red-500/30 bg-red-500/5 p-5 space-y-2">
          <h3 className="text-sm uppercase tracking-[0.2em] text-red-300">Ошибки публикации</h3>
          {meta.failed.map((f) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
              <span>{dt(f.created_at)} · {f.action === 'post' ? 'пост' : 'правка'} · попыток {f.attempts} · {f.last_error}</span>
              <button disabled={!!busy} onClick={() => run(String(f.id), { action: 'retry', ids: [f.event_id] }, () => 'Поставлено заново')} className={`${btn} border border-sky-500/40 text-sky-300`}>↻ Повторить</button>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-2 overflow-x-auto">
        <h3 className="text-sm uppercase tracking-[0.2em] text-amber-400">Последние запуски поиска</h3>
        <table className="w-full text-xs text-zinc-400">
          <thead>
            <tr className="text-left text-zinc-500">
              <th className="py-1 pr-3">Когда</th><th className="pr-3">Источник</th><th className="pr-3">Как</th><th className="pr-3">Найдено</th><th className="pr-3">Новых</th><th className="pr-3">Обновлено</th><th className="pr-3">Дубли</th><th>Итог</th>
            </tr>
          </thead>
          <tbody>
            {meta.runs.map((r) => (
              <tr key={r.id} className="border-t border-zinc-800/60">
                <td className="py-1.5 pr-3 whitespace-nowrap">{dt(r.started_at)}</td>
                <td className="pr-3">{r.source_name}</td>
                <td className="pr-3">{r.trigger === 'cron' ? 'авто' : 'вручную'}</td>
                <td className="pr-3">{r.found}</td>
                <td className="pr-3">{r.created}</td>
                <td className="pr-3">{r.updated}</td>
                <td className="pr-3">{r.duplicates}</td>
                <td className={r.status === 'error' ? 'text-red-400' : ''}>{r.status === 'ok' ? 'ок' : r.status === 'error' ? r.error : r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function EditDialog({ event, onClose, onSaved }: { event: AdminEvent | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const tz = 'Europe/Madrid'
  const time = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
  const [f, setF] = useState({
    title: event?.title || '',
    summary_ru: event?.summary_ru || '',
    category: event?.category || 'other',
    city: event?.city || '',
    venue_name: event?.venue_name || '',
    address: event?.address || '',
    start_date: event ? localDate(event.starts_at, tz) : '',
    start_time: event && !event.time_unknown ? time(event.starts_at) : '',
    end_date: event?.ends_at ? localDate(event.ends_at, tz) : '',
    end_time: event?.ends_at ? time(event.ends_at) : '',
    is_free: event?.is_free ?? null,
    price_min: event?.price_min ?? '',
    price_max: event?.price_max ?? '',
    price_text: event?.price_text || '',
    language: event?.language || '',
    organizer_name: event?.organizer_name || '',
    ticket_url: event?.ticket_url || '',
    source_url: event?.source_url || '',
    image_url: event?.image_url || '',
    event_status: event?.event_status || 'scheduled',
  })
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setErr('')
    const patch = {
      ...f,
      price_min: f.price_min === '' ? null : Number(f.price_min),
      price_max: f.price_max === '' ? null : Number(f.price_max),
    }
    const r = await api(event ? { action: 'update', id: event.id, patch } : { action: 'create', patch })
    setSaving(false)
    if (r.error) return setErr(String(r.error))
    onSaved(event ? 'Сохранено' : 'Мероприятие добавлено (на проверке — одобрите его)')
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-start md:items-center justify-center p-3 overflow-y-auto" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl rounded-3xl border border-zinc-800 bg-zinc-950 p-5 md:p-7 grid md:grid-cols-2 gap-3 my-6">
        <h2 className="md:col-span-2 text-lg font-light text-amber-100">{event ? 'Изменить мероприятие' : 'Новое мероприятие'}</h2>
        {event?.source_excerpt && (
          <div className="md:col-span-2 rounded-xl border border-zinc-800 p-3 text-xs text-zinc-500">
            <b className="text-zinc-400">Фрагмент из источника</b> (не копируйте дословно — напишите своими словами): {event.source_excerpt}
          </div>
        )}
        <div className="md:col-span-2">
          <label className={label}>Название (как показывать на сайте)</label>
          <input className={input} value={f.title} onChange={(e) => set('title', e.target.value)} required maxLength={200} />
        </div>
        <div className="md:col-span-2">
          <label className={label}>Краткое описание на русском</label>
          <textarea className={`${input} min-h-24`} value={f.summary_ru} onChange={(e) => set('summary_ru', e.target.value)} maxLength={1500} />
        </div>
        <div>
          <label className={label}>Категория</label>
          <select className={input} value={f.category} onChange={(e) => set('category', e.target.value)}>
            {EVENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>)}
          </select>
        </div>
        <div>
          <label className={label}>Статус мероприятия</label>
          <select className={input} value={f.event_status} onChange={(e) => set('event_status', e.target.value)}>
            {(Object.keys(EVENT_STATUS_LABELS) as EventStatus[]).map((s) => <option key={s} value={s}>{EVENT_STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div>
          <label className={label}>Город</label>
          <input className={input} list="edit-cities" value={f.city} onChange={(e) => set('city', e.target.value)} />
          <datalist id="edit-cities">{EVENT_CITIES.map((c) => <option key={c.name} value={c.name}>{c.ru}</option>)}</datalist>
        </div>
        <div>
          <label className={label}>Площадка</label>
          <input className={input} value={f.venue_name} onChange={(e) => set('venue_name', e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <label className={label}>Адрес</label>
          <input className={input} value={f.address} onChange={(e) => set('address', e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={label}>Дата начала</label>
            <input type="date" className={input} value={f.start_date} onChange={(e) => set('start_date', e.target.value)} required />
          </div>
          <div>
            <label className={label}>Время (Испания)</label>
            <input type="time" className={input} value={f.start_time} onChange={(e) => set('start_time', e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={label}>Дата окончания</label>
            <input type="date" className={input} value={f.end_date} onChange={(e) => set('end_date', e.target.value)} />
          </div>
          <div>
            <label className={label}>Время окончания</label>
            <input type="time" className={input} value={f.end_time} onChange={(e) => set('end_time', e.target.value)} />
          </div>
        </div>
        <div>
          <label className={label}>Цена</label>
          <select className={input} value={f.is_free === null ? '' : f.is_free ? 'free' : 'paid'} onChange={(e) => set('is_free', e.target.value === '' ? null : e.target.value === 'free')}>
            <option value="">Неизвестно</option>
            <option value="free">Бесплатно</option>
            <option value="paid">Платно</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={label}>От, €</label>
            <input type="number" min={0} step="0.01" className={input} value={f.price_min} onChange={(e) => set('price_min', e.target.value)} />
          </div>
          <div>
            <label className={label}>До, €</label>
            <input type="number" min={0} step="0.01" className={input} value={f.price_max} onChange={(e) => set('price_max', e.target.value)} />
          </div>
        </div>
        <div>
          <label className={label}>Язык мероприятия</label>
          <input className={input} value={f.language} onChange={(e) => set('language', e.target.value)} />
        </div>
        <div>
          <label className={label}>Организатор</label>
          <input className={input} value={f.organizer_name} onChange={(e) => set('organizer_name', e.target.value)} />
        </div>
        <div>
          <label className={label}>Ссылка на билеты</label>
          <input className={input} value={f.ticket_url} onChange={(e) => set('ticket_url', e.target.value)} />
        </div>
        <div>
          <label className={label}>Официальный источник</label>
          <input className={input} value={f.source_url} onChange={(e) => set('source_url', e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <label className={label}>Картинка (https-ссылка, только с разрешением на использование)</label>
          <input className={input} value={f.image_url} onChange={(e) => set('image_url', e.target.value)} />
        </div>
        {err && <div className="md:col-span-2 text-sm text-red-300">{err}</div>}
        <div className="md:col-span-2 flex gap-2">
          <button disabled={saving} className="px-6 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">{saving ? 'Сохраняем…' : 'Сохранить'}</button>
          <button type="button" onClick={onClose} className="px-6 py-3 border border-zinc-700 rounded-full text-xs text-zinc-300">Отмена</button>
        </div>
        {event?.tg_message_id && <p className="md:col-span-2 text-[11px] text-zinc-500">Пост уже в Telegram — при изменении даты, места, цены или статуса он обновится автоматически.</p>}
      </form>
    </div>
  )
}

function Center({ text }: { text: string }) {
  return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">{text}</div>
}

// Добавлено за последние сутки
function isFresh(createdAt: string | null | undefined) {
  return Boolean(createdAt) && Date.now() - new Date(createdAt as string).getTime() < 86400000
}


