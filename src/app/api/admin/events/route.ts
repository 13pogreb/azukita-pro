import { after, connection, type NextRequest } from 'next/server'
import { revalidateTag } from 'next/cache'
import { adminDb, requireAdmin } from '@/lib/server/events/auth'
import { translatePendingEvents } from '@/lib/server/events/translate'
import { loadSettings } from '@/lib/server/events/importer'
import { deleteChannelPost, enqueuePublish, processPublishQueue, telegramTarget } from '@/lib/server/events/telegram'
import { assertSafeUrl, SafeFetchError } from '@/lib/server/events/safeFetch'
import { plain, safeHttpsUrl, safeHttpUrl } from '@/lib/server/events/text'
import { CATEGORY_VALUES, EVENTS_TZ, localDate, provinceForCity, canonicalCity, zonedToUtcIso } from '@/lib/events'

// Админка афиши. Каждая операция проверяет на сервере, что пользователь — администратор,
// и только потом работает с базой секретным ключом.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PAGE = 30
const ADMIN_COLUMNS =
  'id, slug, title, original_title, summary_ru, source_excerpt, language, category, country, province, city, venue_name, address, starts_at, ends_at, time_unknown, is_free, price_min, price_max, currency, price_text, image_url, image_credit, source_url, ticket_url, organizer_name, origin, source_name, moderation_status, moderation_note, event_status, admin_edited, archived, last_checked_at, created_at, tg_status, tg_message_id, tg_posted_at, tg_error'

const VIEWS: Record<string, string[]> = {
  moderation: ['draft', 'pending'],
  approved: ['approved'],
  hidden: ['hidden', 'rejected'],
}

function ids(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && UUID_RE.test(x)).slice(0, 200) : []
}

export async function GET(request: NextRequest) {
  await connection()
  const auth = await requireAdmin()
  if (auth instanceof Response) return auth
  const db = adminDb()
  const sp = request.nextUrl.searchParams

  if (sp.get('section') === 'meta') {
    const since7 = new Date(Date.now() - 7 * 86400_000).toISOString()
    const today = zonedToUtcIso(localDate(new Date(), EVENTS_TZ), '00:00') as string
    const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count || 0)
    const [settings, sources, domains, runs, failed, nDraft, nPending, nApproved, nUpcoming, tgToday, tg7, qPending] = await Promise.all([
      loadSettings(db),
      db.from('event_sources').select('*').order('created_at'),
      db.from('event_allowed_domains').select('*').order('domain'),
      db.from('event_import_runs').select('*').order('started_at', { ascending: false }).limit(20),
      db.from('event_publish_queue').select('id, event_id, action, attempts, last_error, created_at').eq('status', 'failed').order('created_at', { ascending: false }).limit(30),
      count(db.from('events').select('id', { count: 'exact', head: true }).eq('moderation_status', 'draft')),
      count(db.from('events').select('id', { count: 'exact', head: true }).eq('moderation_status', 'pending')),
      count(db.from('events').select('id', { count: 'exact', head: true }).eq('moderation_status', 'approved')),
      count(db.from('events').select('id', { count: 'exact', head: true }).eq('moderation_status', 'approved').eq('archived', false)),
      count(db.from('events').select('id', { count: 'exact', head: true }).gte('tg_posted_at', today)),
      count(db.from('events').select('id', { count: 'exact', head: true }).gte('tg_posted_at', since7)),
      count(db.from('event_publish_queue').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
    ])
    if (sources.error) return Response.json({ error: 'sql_missing' }, { status: 500 })
    const target = telegramTarget()
    return Response.json({
      settings,
      sources: sources.data,
      domains: domains.data,
      runs: runs.data,
      failed: failed.data,
      stats: { draft: nDraft, pending: nPending, approved: nApproved, upcoming: nUpcoming, tgToday, tg7, queuePending: qPending },
      telegram: {
        configured: Boolean(target),
        test: target?.test ?? false,
        chat: target ? (target.test ? 'тестовый чат' : target.chat) : null,
      },
      ticketmasterKey: Boolean(process.env.TICKETMASTER_API_KEY),
      cronSecret: Boolean(process.env.CRON_SECRET),
    })
  }

  const view = VIEWS[sp.get('view') || 'moderation'] ? sp.get('view') || 'moderation' : 'moderation'
  const page = Math.max(1, Math.min(200, Number(sp.get('page')) || 1))
  const q = (sp.get('q') || '').trim().slice(0, 80).replace(/[%_\\,()]/g, ' ')
  let query = db
    .from('events')
    .select(ADMIN_COLUMNS, { count: 'exact' })
    .in('moderation_status', VIEWS[view])
    .range((page - 1) * PAGE, page * PAGE - 1)
  // «Новые»: добавленные за последние N дней, свежие сверху
  const addedDays = Number(sp.get('added'))
  if (addedDays === 1 || addedDays === 3 || addedDays === 7) {
    query = query.gte('created_at', new Date(Date.now() - addedDays * 86400000).toISOString()).order('created_at', { ascending: false })
  } else {
    query = query.order('starts_at', { ascending: true })
  }
  const category = sp.get('category') || ''
  if ((CATEGORY_VALUES as string[]).includes(category)) query = query.eq('category', category)
  if (view !== 'hidden') query = query.eq('archived', false)
  if (q) query = query.ilike('title', `%${q}%`)
  const city = (sp.get('city') || '').slice(0, 80)
  if (city) query = query.eq('city', city)
  const origin = sp.get('origin')
  if (origin === 'import' || origin === 'organizer' || origin === 'admin') query = query.eq('origin', origin)
  const { data, count, error } = await query
  if (error) return Response.json({ error: 'sql_missing' }, { status: 500 })
  return Response.json({ events: data, total: count || 0, pageSize: PAGE })
}

// ---------------------------------------------------------------------------
// Изменения
// ---------------------------------------------------------------------------
const num = (v: unknown, max = 100000) => {
  if (v === null || v === '' || v === undefined) return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : undefined
}

/** Проверяет и очищает поля карточки, присланные из админки. */
function cleanPatch(raw: Record<string, unknown>): { patch: Record<string, unknown>; error?: string } {
  const patch: Record<string, unknown> = {}
  const text = (k: string, max: number, required = false) => {
    if (!(k in raw)) return
    const v = plain(raw[k], max)
    if (required && !v) throw new Error(`Поле «${k}» обязательно`)
    patch[k] = v
  }
  try {
    text('title', 200, true)
    text('original_title', 300)
    text('language', 40)
    text('venue_name', 200)
    text('address', 300)
    text('organizer_name', 200)
    text('price_text', 120)
    text('province', 80)
    text('moderation_note', 500)
    if ('summary_ru' in raw) {
      const v = typeof raw.summary_ru === 'string' ? raw.summary_ru.replace(/<[^>]*>/g, '').trim().slice(0, 1500) : ''
      patch.summary_ru = v || null
    }
    if ('city' in raw) {
      const c = canonicalCity(plain(raw.city, 80))
      patch.city = c
      if (!('province' in raw) || !raw.province) patch.province = provinceForCity(c) ?? patch.province ?? null
    }
    if ('category' in raw) {
      if (!(CATEGORY_VALUES as string[]).includes(String(raw.category))) throw new Error('Неизвестная категория')
      patch.category = raw.category
    }
    if ('event_status' in raw) {
      if (!['scheduled', 'cancelled', 'postponed', 'rescheduled'].includes(String(raw.event_status))) throw new Error('Неизвестный статус')
      patch.event_status = raw.event_status
    }
    // Дата и время приходят по Мадриду: date=YYYY-MM-DD, time=HH:MM
    if ('start_date' in raw) {
      const unknown = !raw.start_time
      const iso = zonedToUtcIso(String(raw.start_date), unknown ? '00:00' : String(raw.start_time))
      if (!iso) throw new Error('Некорректная дата начала')
      patch.starts_at = iso
      patch.time_unknown = unknown
    }
    if ('end_date' in raw) {
      if (!raw.end_date) patch.ends_at = null
      else {
        const iso = zonedToUtcIso(String(raw.end_date), String(raw.end_time || '23:59'))
        if (!iso) throw new Error('Некорректная дата окончания')
        patch.ends_at = iso
      }
    }
    if ('is_free' in raw) patch.is_free = raw.is_free === true ? true : raw.is_free === false ? false : null
    for (const k of ['price_min', 'price_max'] as const) {
      if (k in raw) {
        const n = num(raw[k])
        if (n === undefined) throw new Error('Некорректная цена')
        patch[k] = n
      }
    }
    for (const k of ['source_url', 'ticket_url'] as const) {
      if (k in raw) {
        if (!raw[k]) patch[k] = null
        else {
          const u = safeHttpUrl(raw[k])
          if (!u) throw new Error('Некорректная ссылка')
          patch[k] = u
        }
      }
    }
    if ('image_url' in raw) {
      if (!raw.image_url) patch.image_url = null
      else {
        const u = safeHttpsUrl(raw.image_url)
        if (!u) throw new Error('Картинка должна быть по https-ссылке')
        patch.image_url = u
      }
    }
  } catch (e) {
    return { patch, error: e instanceof Error ? e.message : 'Ошибка в данных' }
  }
  return { patch }
}

// Поля, изменение которых нужно отразить в уже опубликованном посте
const TG_FIELDS = ['title', 'starts_at', 'ends_at', 'time_unknown', 'event_status', 'city', 'venue_name', 'is_free', 'price_min', 'price_max', 'price_text', 'summary_ru']

function kickQueue() {
  // Фоновая отправка после ответа: сайт не ждёт Telegram и не ломается, если он недоступен
  after(async () => {
    try {
      await processPublishQueue(adminDb(), 5)
    } catch (e) {
      console.error('events queue', e instanceof Error ? e.message : 'error')
    }
  })
}

export async function POST(request: NextRequest) {
  await connection()
  const auth = await requireAdmin()
  if (auth instanceof Response) return auth
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body || typeof body.action !== 'string') return Response.json({ error: 'bad_request' }, { status: 400 })
  const db = adminDb()
  const now = new Date().toISOString()
  const list = ids(body.ids)
  const fail = (msg: string, status = 400) => Response.json({ error: msg }, { status })

  switch (body.action) {
    case 'translate_city': {
      const city = typeof body.city === 'string' ? body.city.trim().slice(0,80) : ''
      if (!city && !list.length) return fail('Выберите город или события')
      if (list.length > 20) return fail('Не более 20 событий за запуск')
      const { data, error } = await db.from('event_allowed_domains').select('domain')
      if (error) return fail('Не удалось загрузить источники', 500)
      try {
        const translated = await translatePendingEvents(db, (data || []).map(d => String(d.domain).toLowerCase()), city || undefined, list)
        return Response.json({ ok: true, translated })
      } catch (e) { return fail(e instanceof Error ? e.message : 'Перевод не удался', 503) }
    }
    case 'approve': {
      if (!list.length) return fail('Не выбраны мероприятия')
      const { data, error } = await db
        .from('events')
        .update({ moderation_status: 'approved', approved_at: now, approved_by: auth.userId, moderation_note: null })
        .in('id', list)
        .select('id, starts_at, ends_at, event_status, tg_message_id')
      if (error) return fail(error.message, 500)
      const settings = await loadSettings(db)
      let queued = 0
      if (settings.tg_autopublish && telegramTarget()) {
        for (const e of data || []) {
          const upcoming = new Date(e.ends_at || e.starts_at).getTime() > Date.now()
          if (!e.tg_message_id && upcoming && e.event_status !== 'cancelled' && (await enqueuePublish(db, e.id, 'post'))) queued++
        }
        if (queued) kickQueue()
      }
      // Если пост уже был (например, событие вернули из скрытых) — обновляем его
      for (const e of data || []) if (e.tg_message_id) await enqueuePublish(db, e.id, 'edit')
      revalidateTag('events', 'max')
      return Response.json({ ok: true, approved: data?.length || 0, queued })
    }
    case 'reject':
    case 'hide':
    case 'to_moderation': {
      if (!list.length) return fail('Не выбраны мероприятия')
      const status = body.action === 'reject' ? 'rejected' : body.action === 'hide' ? 'hidden' : 'pending'
      const note = plain(body.note, 500)
      const { data, error } = await db
        .from('events')
        .update({ moderation_status: status, ...(note ? { moderation_note: note } : {}) })
        .in('id', list)
        .select('id, tg_message_id')
      if (error) return fail(error.message, 500)
      // Не дать уйти в канал из очереди и пометить уже опубликованный пост
      await db.from('event_publish_queue').update({ status: 'cancelled' }).in('event_id', list).eq('action', 'post').eq('status', 'pending')
      let edits = 0
      for (const e of data || []) if (e.tg_message_id && (await enqueuePublish(db, e.id, 'edit'))) edits++
      if (edits) kickQueue()
      revalidateTag('events', 'max')
      return Response.json({ ok: true, changed: data?.length || 0 })
    }
    case 'delete': {
      if (!list.length) return fail('Не выбраны мероприятия')
      const { data: rows } = await db.from('events').select('id, tg_chat, tg_message_id').in('id', list)
      for (const r of rows || []) if (r.tg_message_id) await deleteChannelPost(r.tg_chat, r.tg_message_id).catch(() => false)
      const { error } = await db.from('events').delete().in('id', list)
      if (error) return fail(error.message, 500)
      revalidateTag('events', 'max')
      return Response.json({ ok: true, deleted: list.length })
    }
    case 'set_status': {
      if (!list.length) return fail('Не выбраны мероприятия')
      const { patch, error: perr } = cleanPatch({ event_status: body.event_status })
      if (perr) return fail(perr)
      const { data, error } = await db.from('events').update({ ...patch, admin_edited: true }).in('id', list).select('id, tg_message_id')
      if (error) return fail(error.message, 500)
      let edits = 0
      for (const e of data || []) if (e.tg_message_id && (await enqueuePublish(db, e.id, 'edit'))) edits++
      if (edits) kickQueue()
      revalidateTag('events', 'max')
      return Response.json({ ok: true })
    }
    case 'update': {
      const id = ids([body.id])[0]
      if (!id || !body.patch || typeof body.patch !== 'object') return fail('bad_request')
      const { patch, error: perr } = cleanPatch(body.patch as Record<string, unknown>)
      if (perr) return fail(perr)
      const { data: before } = await db.from('events').select('*').eq('id', id).maybeSingle()
      if (!before) return fail('Мероприятие не найдено', 404)
      const { error } = await db.from('events').update({ ...patch, admin_edited: true }).eq('id', id)
      if (error) return fail(error.message, 500)
      const changed = TG_FIELDS.some((k) => k in patch && String(patch[k] ?? '') !== String(before[k] ?? '') && !(k.endsWith('_at') && patch[k] && before[k] && new Date(String(patch[k])).getTime() === new Date(String(before[k])).getTime()))
      if (changed && before.tg_message_id && before.moderation_status === 'approved' && (await enqueuePublish(db, id, 'edit'))) kickQueue()
      revalidateTag('events', 'max')
      return Response.json({ ok: true })
    }
    case 'create': {
      const raw = (body.patch || {}) as Record<string, unknown>
      if (!raw.title || !raw.start_date) return fail('Нужны название и дата')
      const { patch, error: perr } = cleanPatch(raw)
      if (perr) return fail(perr)
      const { data, error } = await db
        .from('events')
        .insert({ category: 'other', ...patch, origin: 'admin', moderation_status: 'pending', admin_edited: true, submitted_by: auth.userId })
        .select('id')
        .single()
      if (error) return fail(error.message, 500)
      return Response.json({ ok: true, id: data.id })
    }
    case 'publish':
    case 'retry': {
      if (!list.length) return fail('Не выбраны мероприятия')
      if (!telegramTarget()) return fail('Telegram-канал не настроен на этом сайте')
      // Повтор: закрываем старые ошибки и ставим заново
      await db.from('event_publish_queue').update({ status: 'cancelled' }).in('event_id', list).eq('status', 'failed')
      const { data } = await db.from('events').select('id, moderation_status, tg_message_id').in('id', list)
      let queued = 0
      for (const e of data || []) {
        if (e.moderation_status !== 'approved') continue
        if (await enqueuePublish(db, e.id, e.tg_message_id ? 'edit' : 'post')) queued++
      }
      if (queued) kickQueue()
      return Response.json({ ok: true, queued })
    }
    case 'skip_telegram': {
      if (!list.length) return fail('Не выбраны мероприятия')
      await db.from('event_publish_queue').update({ status: 'cancelled' }).in('event_id', list).in('status', ['pending', 'failed'])
      await db.from('events').update({ tg_status: 'skipped' }).in('id', list).is('tg_message_id', null)
      return Response.json({ ok: true })
    }
    case 'run_queue': {
      const report = await processPublishQueue(db, 10)
      return Response.json({ ok: true, report })
    }
    case 'settings': {
      const s = (body.settings || {}) as Record<string, unknown>
      const patch: Record<string, unknown> = { updated_at: now }
      if (typeof s.import_enabled === 'boolean') patch.import_enabled = s.import_enabled
      if (typeof s.tg_autopublish === 'boolean') patch.tg_autopublish = s.tg_autopublish
      const int = (v: unknown, min: number, max: number) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? v : undefined)
      if (int(s.tg_daily_limit, 0, 50) !== undefined) patch.tg_daily_limit = s.tg_daily_limit
      if (int(s.max_import_per_run, 1, 1000) !== undefined) patch.max_import_per_run = s.max_import_per_run
      if (int(s.days_ahead, 1, 365) !== undefined) patch.days_ahead = s.days_ahead
      if (Array.isArray(s.cities)) {
        patch.cities = [...new Set(s.cities.map((c) => canonicalCity(plain(c, 80))).filter((c): c is string => Boolean(c)))].slice(0, 30)
      }
      if (Array.isArray(s.categories)) patch.categories = s.categories.filter((c) => (CATEGORY_VALUES as string[]).includes(String(c)))
      // Платный ИИ включается только вручную и только с бюджетом
      if (typeof s.ai_enabled === 'boolean') patch.ai_enabled = s.ai_enabled
      if (num(s.ai_monthly_budget_eur, 1000) !== undefined && s.ai_monthly_budget_eur !== undefined) patch.ai_monthly_budget_eur = num(s.ai_monthly_budget_eur, 1000) ?? 0
      if (int(s.ai_daily_request_limit, 0, 10000) !== undefined) patch.ai_daily_request_limit = s.ai_daily_request_limit
      const { error } = await db.from('event_settings').update(patch).eq('id', true)
      if (error) return fail(error.message, 500)
      return Response.json({ ok: true })
    }
    case 'source_save': {
      const s = (body.source || {}) as Record<string, unknown>
      const kind = String(s.kind || '')
      if (!['ticketmaster', 'madrid_open_data', 'ics', 'rss', 'jsonld'].includes(kind)) return fail('Неизвестный тип источника')
      const name = plain(s.name, 120)
      if (!name) return fail('Укажите название источника')
      let url: string | null = null
      if (kind !== 'ticketmaster') {
        const { data: domains } = await db.from('event_allowed_domains').select('domain')
        try {
          url = (await assertSafeUrl(String(s.url || ''), (domains || []).map((d) => d.domain))).toString()
        } catch (e) {
          return fail(e instanceof SafeFetchError ? e.message : 'Некорректный адрес')
        }
      }
      const row = {
        name,
        kind,
        url,
        enabled: s.enabled === true,
        default_city: canonicalCity(plain(s.default_city, 80)),
        default_province: plain(s.default_province, 80) || provinceForCity(canonicalCity(plain(s.default_city, 80))),
        default_category: (CATEGORY_VALUES as string[]).includes(String(s.default_category)) ? s.default_category : null,
        max_events: Math.max(1, Math.min(300, Number(s.max_events) || 100)),
        notes: plain(s.notes, 300),
      }
      const id = ids([s.id])[0]
      const { error } = id ? await db.from('event_sources').update(row).eq('id', id) : await db.from('event_sources').insert(row)
      if (error) return fail(error.message, 500)
      return Response.json({ ok: true })
    }
    case 'source_toggle': {
      const id = ids([body.id])[0]
      if (!id) return fail('bad_request')
      const { error } = await db.from('event_sources').update({ enabled: body.enabled === true }).eq('id', id)
      if (error) return fail(error.message, 500)
      return Response.json({ ok: true })
    }
    case 'source_delete': {
      const id = ids([body.id])[0]
      if (!id) return fail('bad_request')
      const { error } = await db.from('event_sources').delete().eq('id', id)
      if (error) return fail(error.message, 500)
      return Response.json({ ok: true })
    }
    case 'domain_add': {
      const domain = String(body.domain || '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '')
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(domain) || domain.length > 120) return fail('Некорректный домен')
      const { error } = await db.from('event_allowed_domains').upsert({ domain, note: plain(body.note, 200) })
      if (error) return fail(error.message, 500)
      return Response.json({ ok: true })
    }
    case 'domain_delete': {
      const domain = String(body.domain || '').toLowerCase()
      const { error } = await db.from('event_allowed_domains').delete().eq('domain', domain)
      if (error) return fail(error.message, 500)
      return Response.json({ ok: true })
    }
    default:
      return fail('unknown_action')
  }
}
