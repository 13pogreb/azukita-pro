import { connection, type NextRequest } from 'next/server'
import { adminDb, ensureWebhook, telegramApi, telegramConfigured } from '@/lib/server/telegram'
import { cleanupRoomImages, sendRoomReminders } from '@/lib/server/roomReminders'
import { DEAL_CHECK_STATUSES, isClosedRequestStatus } from '@/lib/requestStatus'
import { closedDealButtons } from '@/lib/dealCheckPolicy'
import { SITE_URL } from '@/lib/site'

// Раз в день (Vercel Cron, см. vercel.json): клиентам, у которых вчера или раньше прошло мероприятие,
// бот присылает вопрос «Мероприятие состоялось?» со ссылкой в кабинет. Каждому заказу — один раз.
// Ответ клиент даёт в кабинете (блок «Как прошло мероприятие?»). SQL: supabase/deal-confirmations.sql
// Заодно отправляет напоминания из комнат праздника (src/lib/server/roomReminders.ts).

const DAYS_BACK = 14
const LIMIT = 200

export async function GET(request: NextRequest) {
  // Всегда выполнять при вызове, а не один раз при сборке сайта
  await connection()
  // Если задан CRON_SECRET, Vercel присылает его в заголовке; чужие вызовы отклоняем
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!telegramConfigured()) return Response.json({ sent: 0, reason: 'not_configured' })

  const db = adminDb()
  const rooms = await sendRoomReminders(db, request.nextUrl.origin).catch(() => ({ sent: 0, reason: 'error' }))
  const roomImages = await cleanupRoomImages(db).catch(() => ({ removed: 0 }))
  const deals = await dealCheck(db, request.nextUrl.origin)
  return Response.json({ ...deals, rooms, roomImages }, { status: 'error' in deals ? 500 : 200 })
}

async function dealCheck(db: ReturnType<typeof adminDb>, origin: string) {
  const today = new Date().toISOString().slice(0, 10)
  const from = new Date(Date.now() - DAYS_BACK * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  const { data: reqs, error } = await db
    .from('requests')
    .select('id, client_id, specialist_id, event_date, kind, status')
    .in('status', DEAL_CHECK_STATUSES)
    .gte('event_date', from)
    .lt('event_date', today)
    .not('client_id', 'is', null)
    .limit(1000)
  if (error) return { sent: 0, reason: 'db_error', error: true }

  const list = (reqs || []).filter((r) => r.kind !== 'marketing' && r.client_id !== r.specialist_id)
  if (list.length === 0) return { sent: 0 }
  const ids = list.map((r) => r.id)

  const [sentRes, answeredRes] = await Promise.all([
    db.from('deal_check_sent').select('request_id').in('request_id', ids),
    db.from('deal_confirmations').select('request_id').in('request_id', ids),
  ])
  // Таблиц ещё нет — SQL не запущен
  if (sentRes.error || answeredRes.error) return { sent: 0, reason: 'sql_missing' }
  const skip = new Set([...(sentRes.data || []), ...(answeredRes.data || [])].map((x) => x.request_id as string))
  const outstanding = list.filter((r) => !skip.has(r.id))
  if (outstanding.length === 0) return { sent: 0 }

  // Unlinked clients must not consume the daily send limit on every retry.
  const clientIds = [...new Set(outstanding.map((r) => r.client_id as string))]
  const chats = new Map<string, number>()
  for (let offset = 0; offset < clientIds.length; offset += 100) {
    const { data, error } = await db.from('telegram_links').select('user_id, chat_id')
      .in('user_id', clientIds.slice(offset, offset + 100))
    if (error) return { sent: 0, reason: 'db_error', error: true }
    for (const link of data || []) chats.set(link.user_id as string, link.chat_id)
  }
  const todo = outstanding.filter((r) => chats.has(r.client_id as string)).slice(0, LIMIT)
  if (todo.length === 0) return { sent: 0 }
  const specialistIds = [...new Set(todo.map((r) => r.specialist_id as string))]
  const { data: profiles, error: namesError } = await db.from('profiles').select('id, full_name').in('id', specialistIds)
  if (namesError) return { sent: 0, reason: 'db_error', error: true }
  const names = new Map((profiles || []).map((p) => [p.id as string, (p.full_name as string | null) || 'специалист']))

  // Existing bot installations were subscribed only to message updates. Enable callbacks
  // before the first closed-order question; do not send unusable buttons if registration fails.
  let callbackSetupFailed = false
  if (todo.some((r) => isClosedRequestStatus(r.status))) {
    try {
      if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') {
        throw new Error('Callback registration is restricted to production')
      }
      await ensureWebhook(SITE_URL)
    } catch (e) {
      console.error('deal check webhook registration failed', e)
      callbackSetupFailed = true
    }
  }
  let sent = 0
  let recordErrors = 0
  for (const r of todo) {
    const chatId = chats.get(r.client_id as string)
    const closed = isClosedRequestStatus(r.status)
    if (closed && callbackSetupFailed) continue
    if (chatId) {
      const date = new Date(r.event_date + 'T12:00:00').toLocaleDateString('ru-RU')
      try {
        await telegramApi('sendMessage', {
          chat_id: chatId,
          text: closed
            ? `Мероприятие всё-таки состоялось с этим специалистом?\n\n📅 ${date}\n👤 ${names.get(r.specialist_id as string) || 'специалист'}`
            : `🎉 Как прошло мероприятие ${date} с ${names.get(r.specialist_id as string) || 'специалистом'}?\n\n` +
              'Подтвердите в кабинете, что всё состоялось, укажите итоговую сумму и оставьте отзыв. Это займёт минуту ' +
              'и помогает нам держать в каталоге только честных специалистов.',
          reply_markup: closed ? closedDealButtons(r.id) : { inline_keyboard: [[{ text: 'Ответить', url: `${origin}/dashboard` }]] },
        })
        sent++
        const { error: recordError } = await db.from('deal_check_sent').upsert({ request_id: r.id })
        if (recordError) {
          recordErrors++
          console.error('deal check delivery recorded unsuccessfully', recordError)
        }
      } catch (e) {
        const text = String(e)
        if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
          await db.from('telegram_links').delete().eq('user_id', r.client_id)
        }
      }
    }
    // No Telegram or unsuccessful send: do not mark as sent; retry on a subsequent cron run.
  }
  return { sent, checked: todo.length, recordErrors, callbackSetupFailed }
}
