import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'
import { pushConfigured, sendPush } from '@/lib/server/push'

// Вызывается сайтом сразу после того, как клиент отправил специалисту новую заявку.
// Отправляет специалисту в Telegram только факт «у вас новая заявка», без данных клиента.
export async function POST(request: NextRequest) {
  if (!telegramConfigured() && !pushConfigured()) return Response.json({ sent: false, reason: 'not_configured' })

  const body = await request.json().catch(() => null)
  const specialistId = typeof body?.specialistId === 'string' ? body.specialistId : null
  if (!specialistId) return Response.json({ error: 'bad_request' }, { status: 400 })

  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (user.id === specialistId) return Response.json({ sent: false, reason: 'no_recipient' })

  // Проверяем, что этот пользователь действительно только что отправил заявку этому специалисту
  const db = adminDb()
  const { data: req } = await db
    .from('requests')
    .select('id, created_at')
    .eq('client_id', user.id)
    .eq('specialist_id', specialistId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!req) return Response.json({ error: 'not_found' }, { status: 404 })
  if (Date.now() - new Date(req.created_at).getTime() > 10 * 60 * 1000) {
    return Response.json({ sent: false, reason: 'too_old' })
  }

  // Push на телефон: независимо от того, подключён ли Telegram
  const pushed = await sendPush(db, [specialistId], {
    title: '📩 Новая заявка',
    body: 'Вам пришла новая заявка на AZUKITA PRO. Откройте, чтобы ответить клиенту.',
    url: '/dashboard',
    tag: `request-${req.id}`,
  })
  if (!telegramConfigured()) return Response.json({ sent: pushed > 0, push: pushed })

  const { data: link } = await db
    .from('telegram_links')
    .select('chat_id')
    .eq('user_id', specialistId)
    .maybeSingle()
  if (!link) return Response.json({ sent: false, reason: 'not_linked' })

  // Новая заявка важнее паузы между уведомлениями о чате, поэтому паузу не ждём.
  // Но об одной и той же заявке уведомляем один раз: отмечаем время и шлём,
  // только если после создания заявки уведомлений ещё не было.
  const { data: claimed } = await db
    .from('telegram_links')
    .update({ last_notified_at: new Date().toISOString() })
    .eq('user_id', specialistId)
    .or(`last_notified_at.is.null,last_notified_at.lt."${new Date(req.created_at).toISOString()}"`)
    .select('user_id')
  if (!claimed?.length) return Response.json({ sent: false, reason: 'already_sent' })

  const dashboardUrl = `${request.nextUrl.origin}/dashboard`
  try {
    await telegramApi('sendMessage', {
      chat_id: link.chat_id,
      text: '📩 Вам пришла новая заявка на сайте AZUKITA PRO!\n\nОткройте личный кабинет, чтобы посмотреть её и ответить клиенту.',
      reply_markup: { inline_keyboard: [[{ text: 'Открыть заявки', url: dashboardUrl }]] },
    })
  } catch (e) {
    const text = String(e)
    // Человек заблокировал бота — убираем привязку
    if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
      await db.from('telegram_links').delete().eq('user_id', specialistId)
    }
    console.error('telegram notify-request', e)
    return Response.json({ sent: false, reason: 'send_failed' })
  }

  return Response.json({ sent: true })
}
