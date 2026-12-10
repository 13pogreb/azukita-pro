// Публикация мероприятий в Telegram-канал «Давай сходим?» через очередь.
//
// Безопасность и надёжность:
//   * на рабочем сайте пишем только в канал из EVENTS_TELEGRAM_CHANNEL (например, @azukita_events);
//   * на тестовых сайтах (Preview) — только в тестовый чат EVENTS_TELEGRAM_TEST_CHAT, в канал — никогда;
//   * одно событие не публикуется дважды: уникальная запись в очереди + проверка tg_message_id;
//   * лимит постов в сутки из настроек; ошибки и «Too Many Requests» обрабатываются с повтором позже;
//   * если результат отправки неизвестен (сбой посреди отправки) — автоматически НЕ повторяем,
//     задача помечается ошибкой и ждёт решения администратора;
//   * весь внешний текст экранируется (HTML parse mode), ссылки — только наши.

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  EVENTS_TZ,
  categoryInfo,
  cityRu,
  eventPath,
  formatEventPrice,
  formatEventWhen,
  localDate,
  zonedToUtcIso,
  addDays,
  type PublicEvent,
} from '@/lib/events'
import { SITE_URL } from '@/lib/site'

type Db = SupabaseClient
export type PublishAction = 'post' | 'edit'

const MAX_ATTEMPTS = 5
const STUCK_MS = 15 * 60 * 1000
const PAUSE_BETWEEN_POSTS_MS = 1500
const TEASER = 220
export const MORE_BUTTON = '👉 Смотреть подробнее'

export function telegramTarget(): { chat: string; test: boolean } | null {
  if (!process.env.TELEGRAM_BOT_TOKEN) return null
  if (process.env.VERCEL_ENV === 'production') {
    const ch = (process.env.EVENTS_TELEGRAM_CHANNEL || '').trim()
    return ch ? { chat: ch, test: false } : null
  }
  const test = (process.env.EVENTS_TELEGRAM_TEST_CHAT || '').trim()
  return test ? { chat: test, test: true } : null
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const hashtag = (s: string) => {
  const t = s.replace(/[^\p{L}\p{N}]+/gu, '')
  return t ? `#${t}` : ''
}

export function eventUrlWithUtm(slug: string) {
  const u = new URL(eventPath(slug), SITE_URL)
  u.searchParams.set('utm_source', 'telegram')
  u.searchParams.set('utm_medium', 'social')
  u.searchParams.set('utm_campaign', 'azukita_events')
  u.searchParams.set('utm_content', slug.slice(0, 60))
  return u.toString()
}

type EventForPost = PublicEvent & { moderation_status: string }

/** Адрес фирменной карточки события (картинка генерируется сайтом). */
export function brandedCardUrl(slug: string, version?: string) {
  const u = new URL(`${eventPath(slug)}/opengraph-image`, SITE_URL)
  if (version) u.searchParams.set('v', String(new Date(version).getTime() || ''))
  return u.toString()
}

/** Текст поста (HTML для Telegram). limit — 1024 для подписи к фото, 4096 для сообщения. */
export function buildPostText(e: EventForPost, limit: number) {
  const cat = categoryInfo(e.category)
  const lines: string[] = []
  if (e.event_status === 'cancelled') lines.push('❌ <b>ОТМЕНЕНО</b>')
  else if (e.event_status === 'postponed') lines.push('⚠️ <b>ПЕРЕНЕСЕНО — новая дата уточняется</b>')
  else if (e.event_status === 'rescheduled') lines.push('⚠️ <b>НОВАЯ ДАТА</b>')
  if (e.moderation_status !== 'approved') lines.push('🚫 <b>Снято с публикации</b>')
  lines.push(`🎉 <b>${esc(e.title)}</b>`)
  const place = [cityRu(e.city), e.venue_name].filter(Boolean).join(', ')
  if (place) lines.push(`📍 ${esc(place)}`)
  lines.push(`📅 ${esc(formatEventWhen(e))}`)
  lines.push(`🎟 ${esc(formatEventPrice(e))}`)
  const tags = [hashtag(cityRu(e.city)), hashtag(cat.tag), '#ДавайСходим'].filter(Boolean).join(' ')
  const head = lines.join('\n')
  // В канале — только «кусочек»: остальное на сайте по кнопке
  let summary = (e.summary_ru || '').trim()
  if (summary.length > TEASER) summary = summary.slice(0, TEASER).replace(/\s+\S*$/, '') + '…'
  const footer = (e.origin === 'import' ? '\n\nℹ️ Мероприятие из открытого источника, AZUKITA PRO не организатор.' : '') + `\n\n${tags}`
  const room = limit - head.length - footer.length - 4
  if (summary && room > 40) {
    if (esc(summary).length > room) summary = summary.slice(0, Math.max(0, room - 40)).replace(/\s+\S*$/, '') + '…'
    return `${head}\n\n${esc(summary)}${footer}`
  }
  return `${head}${footer}`.slice(0, limit)
}

interface TgResult<T> {
  ok: boolean
  result?: T
  error_code?: number
  description?: string
  parameters?: { retry_after?: number }
}

async function tg<T>(method: string, payload: Record<string, unknown>): Promise<TgResult<T>> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    })
    const json = (await res.json().catch(() => null)) as TgResult<T> | null
    return json || { ok: false, error_code: res.status, description: `HTTP ${res.status}` }
  } catch (e) {
    // Сеть/таймаут: результат неизвестен (сообщение могло уйти)
    return { ok: false, error_code: -1, description: e instanceof Error ? e.name : 'network' }
  }
}

/** Ставит задачу в очередь. Повторная постановка того же действия игнорируется. */
export async function enqueuePublish(db: Db, eventId: string, action: PublishAction) {
  const { error } = await db.from('event_publish_queue').insert({ event_id: eventId, action })
  if (error && error.code !== '23505') return false
  if (action === 'post' && !error) {
    await db.from('events').update({ tg_status: 'queued', tg_error: null }).eq('id', eventId).is('tg_message_id', null)
  }
  return true
}

function madridDayStartIso() {
  return zonedToUtcIso(localDate(new Date(), EVENTS_TZ), '00:00') as string
}
function nextMorningIso() {
  return zonedToUtcIso(addDays(localDate(new Date(), EVENTS_TZ), 1), '00:05') as string
}

interface QueueRow {
  id: number
  event_id: string
  action: 'post' | 'edit' | 'delete'
  attempts: number
}

export interface QueueReport {
  reason?: string
  posted: number
  edited: number
  failed: number
  deferred: number
}

/** Обрабатывает очередь. Вызывается после одобрения (в фоне) и по расписанию. */
export async function processPublishQueue(db: Db, max = 10): Promise<QueueReport> {
  const report: QueueReport = { posted: 0, edited: 0, failed: 0, deferred: 0 }
  const target = telegramTarget()
  if (!target) return { ...report, reason: 'not_configured' }

  // Зависшие отправки: результат неизвестен — не повторяем автоматически
  await db
    .from('event_publish_queue')
    .update({ status: 'failed', last_error: 'Отправка прервалась. Проверьте канал и нажмите «Повторить», если поста нет.' })
    .eq('status', 'processing')
    .lt('locked_at', new Date(Date.now() - STUCK_MS).toISOString())

  const { data: settings } = await db.from('event_settings').select('tg_daily_limit').eq('id', true).maybeSingle()
  const dailyLimit = settings?.tg_daily_limit ?? 5
  const { count: postedToday } = await db
    .from('events')
    .select('id', { count: 'exact', head: true })
    .gte('tg_posted_at', madridDayStartIso())
  let left = Math.max(0, dailyLimit - (postedToday || 0))

  const { data: jobs } = await db
    .from('event_publish_queue')
    .select('id, event_id, action, attempts')
    .eq('status', 'pending')
    .lte('next_attempt_at', new Date().toISOString())
    .order('action', { ascending: false }) // сначала правки (edit), потом новые посты
    .order('created_at')
    .limit(max)

  let first = true
  for (const job of (jobs || []) as QueueRow[]) {
    if (job.action === 'post' && left <= 0) {
      await db.from('event_publish_queue').update({ next_attempt_at: nextMorningIso() }).eq('id', job.id).eq('status', 'pending')
      report.deferred++
      continue
    }
    // Захватываем задачу атомарно: если её уже взял другой процесс — пропускаем
    const { data: claimed } = await db
      .from('event_publish_queue')
      .update({ status: 'processing', locked_at: new Date().toISOString(), attempts: job.attempts + 1 })
      .eq('id', job.id)
      .eq('status', 'pending')
      .select('id')
    if (!claimed?.length) continue

    if (!first) await new Promise((r) => setTimeout(r, PAUSE_BETWEEN_POSTS_MS))
    first = false

    const outcome = await runJob(db, job, target.chat)
    if (outcome === 'posted') {
      report.posted++
      left--
    } else if (outcome === 'edited') report.edited++
    else if (outcome === 'failed') report.failed++
  }
  return report
}

async function finishJob(db: Db, id: number, status: 'done' | 'failed' | 'cancelled', error?: string) {
  await db
    .from('event_publish_queue')
    .update({ status, done_at: new Date().toISOString(), last_error: error ? error.slice(0, 300) : null, locked_at: null })
    .eq('id', id)
}

async function retryLater(db: Db, job: QueueRow, error: string, delaySec?: number) {
  const attempts = job.attempts + 1
  if (attempts >= MAX_ATTEMPTS) {
    await finishJob(db, job.id, 'failed', error)
    return 'failed' as const
  }
  const wait = delaySec ?? Math.min(3600, 60 * 2 ** attempts)
  await db
    .from('event_publish_queue')
    .update({ status: 'pending', locked_at: null, last_error: error.slice(0, 300), next_attempt_at: new Date(Date.now() + wait * 1000).toISOString() })
    .eq('id', job.id)
  return 'retry' as const
}

async function runJob(db: Db, job: QueueRow, chat: string): Promise<'posted' | 'edited' | 'failed' | 'retry' | 'skipped'> {
  const { data: ev } = await db.from('events').select('*').eq('id', job.event_id).maybeSingle()
  if (!ev) {
    await finishJob(db, job.id, 'cancelled', 'Мероприятие удалено')
    return 'skipped'
  }
  const e = ev as EventForPost & { tg_message_id: number | null; tg_has_photo: boolean | null; tg_chat: string | null }
  // Свои билеты: кнопка ведёт сразу к покупке
  const selling = Boolean(ev.tickets_enabled) && !['failed', 'cancelled'].includes(String(ev.tickets_status)) && e.event_status !== 'cancelled'
  const keyboard = {
    inline_keyboard: [
      selling
        ? [{ text: ev.is_free ? '📝 Записаться' : '🎟 Купить билет', url: eventUrlWithUtm(e.slug).replace(/#.*$/, '') + '#tickets' }]
        : [{ text: MORE_BUTTON, url: eventUrlWithUtm(e.slug) }],
    ],
  }
  // Своя афиша события или фирменная карточка «Давай сходим?»
  const photo = e.image_url || brandedCardUrl(e.slug, e.updated_at)

  if (job.action === 'post') {
    if (e.tg_message_id) {
      await finishJob(db, job.id, 'cancelled', 'Уже опубликовано')
      return 'skipped'
    }
    if (e.moderation_status !== 'approved' || e.archived || new Date(e.ends_at || e.starts_at).getTime() < Date.now()) {
      await finishJob(db, job.id, 'cancelled', 'Не одобрено или уже прошло')
      await db.from('events').update({ tg_status: 'skipped' }).eq('id', e.id).is('tg_message_id', null)
      return 'skipped'
    }
    let withPhoto = true
    let res = await tg<{ message_id: number }>('sendPhoto', { chat_id: chat, photo, caption: buildPostText(e, 1024), parse_mode: 'HTML', reply_markup: keyboard })
    // Telegram не смог скачать картинку — отправляем без неё
    if (!res.ok && res.error_code === 400 && /photo|image|url|file|wrong type/i.test(res.description || '')) {
      withPhoto = false
      res = await tg('sendMessage', { chat_id: chat, text: buildPostText(e, 4096), parse_mode: 'HTML', reply_markup: keyboard, link_preview_options: { is_disabled: true } })
    }
    if (res.ok && res.result?.message_id) {
      await db
        .from('events')
        .update({ tg_status: 'sent', tg_chat: chat, tg_message_id: res.result.message_id, tg_has_photo: withPhoto, tg_posted_at: new Date().toISOString(), tg_error: null })
        .eq('id', e.id)
      await finishJob(db, job.id, 'done')
      return 'posted'
    }
    const err = `${res.error_code}: ${res.description || 'ошибка'}`
    if (res.error_code === -1) {
      // Неизвестно, ушло ли сообщение — не повторяем сами, чтобы не было двойного поста
      await finishJob(db, job.id, 'failed', 'Нет ответа от Telegram. Проверьте канал и нажмите «Повторить», если поста нет.')
      await db.from('events').update({ tg_status: 'failed', tg_error: 'Нет ответа от Telegram' }).eq('id', e.id)
      return 'failed'
    }
    // 400/403 — ошибка в данных или у бота нет прав в канале: повтор не поможет
    const outcome =
      res.error_code === 400 || res.error_code === 403
        ? (await finishJob(db, job.id, 'failed', err), 'failed' as const)
        : await retryLater(db, job, err, res.parameters?.retry_after)
    if (outcome === 'failed') {
      await db.from('events').update({ tg_status: 'failed', tg_error: err.slice(0, 300) }).eq('id', e.id)
      return 'failed'
    }
    return 'retry'
  }

  // Правка уже опубликованного поста (новая дата, отмена, снятие с публикации)
  if (!e.tg_message_id || !e.tg_chat) {
    await finishJob(db, job.id, 'cancelled', 'Пост ещё не опубликован')
    return 'skipped'
  }
  const res = e.tg_has_photo && !e.image_url
    ? // Фирменная карточка содержит дату и статус — обновляем и картинку
      await tg('editMessageMedia', { chat_id: e.tg_chat, message_id: e.tg_message_id, media: { type: 'photo', media: photo, caption: buildPostText(e, 1024), parse_mode: 'HTML' }, reply_markup: keyboard })
    : e.tg_has_photo
    ? await tg('editMessageCaption', { chat_id: e.tg_chat, message_id: e.tg_message_id, caption: buildPostText(e, 1024), parse_mode: 'HTML', reply_markup: keyboard })
    : await tg('editMessageText', { chat_id: e.tg_chat, message_id: e.tg_message_id, text: buildPostText(e, 4096), parse_mode: 'HTML', reply_markup: keyboard, link_preview_options: { is_disabled: true } })
  if (res.ok || /not modified/i.test(res.description || '')) {
    await finishJob(db, job.id, 'done')
    return 'edited'
  }
  const err = `${res.error_code}: ${res.description || 'ошибка'}`
  if (res.error_code === 400 || res.error_code === 403) {
    await finishJob(db, job.id, 'failed', err)
    return 'failed'
  }
  return retryLater(db, job, err, res.parameters?.retry_after)
}

/** Удаляет пост из канала (когда администратор удаляет мероприятие). Ошибки не мешают удалению. */
export async function deleteChannelPost(chat: string | null, messageId: number | null) {
  if (!chat || !messageId || !process.env.TELEGRAM_BOT_TOKEN) return false
  const res = await tg('deleteMessage', { chat_id: chat, message_id: messageId })
  return res.ok
}
