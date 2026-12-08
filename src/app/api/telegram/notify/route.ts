import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'
import { pushConfigured, sendPush } from '@/lib/server/push'

// Не чаще одного уведомления одному человеку за это время, чтобы не засыпать его при живой переписке
const COOLDOWN_MS = 5 * 60 * 1000

// Вызывается сайтом сразу после отправки сообщения в чате.
// Отправляет получателю в Telegram только факт «у вас новое сообщение», без текста.
export async function POST(request: NextRequest) {
  if (!telegramConfigured() && !pushConfigured()) return Response.json({ sent: false, reason: 'not_configured' })

  const body = await request.json().catch(() => null)
  const messageId = typeof body?.messageId === 'string' ? body.messageId : null
  if (!messageId) return Response.json({ error: 'bad_request' }, { status: 400 })

  // Проверяем от имени пользователя: сообщение существует, он его участник и он его отправил
  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { data: msg } = await supabase
    .from('messages')
    .select('id, request_id, sender_id, created_at')
    .eq('id', messageId)
    .maybeSingle()
  if (!msg || msg.sender_id !== user.id) return Response.json({ error: 'not_found' }, { status: 404 })
  if (Date.now() - new Date(msg.created_at).getTime() > 10 * 60 * 1000) {
    return Response.json({ sent: false, reason: 'too_old' })
  }

  const db = adminDb()
  const { data: req } = await db
    .from('requests')
    .select('client_id, specialist_id')
    .eq('id', msg.request_id)
    .maybeSingle()
  if (!req) return Response.json({ sent: false, reason: 'no_request' })

  const recipientId = req.client_id === user.id ? req.specialist_id : req.client_id
  if (!recipientId || recipientId === user.id) return Response.json({ sent: false, reason: 'no_recipient' })

  // Push на телефон: независимо от того, подключён ли Telegram
  const pushed = await sendPush(
    db,
    [recipientId],
    { title: '🔔 Новое сообщение', body: 'Вам написали на AZUKITA PRO. Откройте, чтобы прочитать и ответить.', url: '/dashboard', tag: 'chat' },
    { cooldownMs: COOLDOWN_MS }
  )
  if (!telegramConfigured()) return Response.json({ sent: pushed > 0, push: pushed })

  const { data: link } = await db
    .from('telegram_links')
    .select('chat_id, last_notified_at')
    .eq('user_id', recipientId)
    .maybeSingle()
  if (!link) return Response.json({ sent: false, reason: 'not_linked' })

  const now = Date.now()
  if (link.last_notified_at && now - new Date(link.last_notified_at).getTime() < COOLDOWN_MS) {
    return Response.json({ sent: false, reason: 'cooldown' })
  }

  // Сначала отмечаем время (защита от двойной отправки), потом шлём
  const { data: claimed } = await db
    .from('telegram_links')
    .update({ last_notified_at: new Date(now).toISOString() })
    .eq('user_id', recipientId)
    .or(`last_notified_at.is.null,last_notified_at.lt."${new Date(now - COOLDOWN_MS).toISOString()}"`)
    .select('user_id')
  if (!claimed?.length) return Response.json({ sent: false, reason: 'cooldown' })

  const dashboardUrl = `${request.nextUrl.origin}/dashboard`
  try {
    await telegramApi('sendMessage', {
      chat_id: link.chat_id,
      text: '🔔 У вас новое сообщение на сайте AZUKITA PRO.\n\nОткройте личный кабинет, чтобы прочитать и ответить.',
      reply_markup: { inline_keyboard: [[{ text: 'Открыть сообщения', url: dashboardUrl }]] },
    })
  } catch (e) {
    const text = String(e)
    // Человек заблокировал бота — убираем привязку
    if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
      await db.from('telegram_links').delete().eq('user_id', recipientId)
    }
    console.error('telegram notify', e)
    return Response.json({ sent: false, reason: 'send_failed' })
  }

  return Response.json({ sent: true })
}
