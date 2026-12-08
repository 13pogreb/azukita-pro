import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'
import { pushConfigured, sendPush } from '@/lib/server/push'
import { statusChangeText } from '@/lib/requestStatus'
import { earnedForRequest } from '@/lib/server/loyaltyBot'
import { formatPoints, pointsText } from '@/lib/loyalty'

// Вызывается сайтом сразу после того, как участник заявки поменял её статус.
// Сообщает второй стороне в Telegram новый статус (без личных данных).
export async function POST(request: NextRequest) {
  if (!telegramConfigured() && !pushConfigured()) return Response.json({ sent: false, reason: 'not_configured' })

  const body = await request.json().catch(() => null)
  const requestId = typeof body?.requestId === 'string' ? body.requestId : null
  if (!requestId) return Response.json({ error: 'bad_request' }, { status: 400 })

  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  // Читаем заявку от имени пользователя: так база сама проверит, что он её участник
  const { data: req } = await supabase
    .from('requests')
    .select('id, client_id, specialist_id, status, updated_at, reject_reason')
    .eq('id', requestId)
    .maybeSingle()
  if (!req || (user.id !== req.client_id && user.id !== req.specialist_id)) {
    return Response.json({ error: 'not_found' }, { status: 404 })
  }
  // Уведомляем только о только что сделанном изменении
  if (!req.updated_at || Date.now() - new Date(req.updated_at).getTime() > 2 * 60 * 1000) {
    return Response.json({ sent: false, reason: 'too_old' })
  }

  const recipientId = user.id === req.specialist_id ? req.client_id : req.specialist_id
  if (!recipientId || recipientId === user.id) return Response.json({ sent: false, reason: 'no_recipient' })

  const db = adminDb()

  // Push на телефон: независимо от того, подключён ли Telegram
  const pushed = await sendPush(db, [recipientId], {
    title: 'Статус заявки изменился',
    body: statusChangeText(req.status, recipientId === req.client_id, req.reject_reason),
    url: '/dashboard',
    tag: `status-${req.id}`,
  })
  if (!telegramConfigured()) return Response.json({ sent: pushed > 0, push: pushed })
  const { data: link } = await db.from('telegram_links').select('chat_id').eq('user_id', recipientId).maybeSingle()
  if (!link) return Response.json({ sent: false, reason: 'not_linked' })

  const forClient = recipientId === req.client_id

  // Программа лояльности: сообщаем клиенту, сколько баллов начислено за выполненный заказ
  let pointsNote = ''
  if (forClient && req.status === 'completed') {
    const earned = await earnedForRequest(db, req.id).catch(() => null)
    if (earned && earned.points > 0) {
      pointsNote = `\n\n💎 Вам начислено ${pointsText(earned.points)}. Баланс у этого специалиста: ${formatPoints(earned.balance)} € — их можно потратить на следующий заказ у него.`
    }
  }

  try {
    await telegramApi('sendMessage', {
      chat_id: link.chat_id,
      text: statusChangeText(req.status, forClient, req.reject_reason) + pointsNote + '\n\nПодробности в личном кабинете.',
      reply_markup: { inline_keyboard: [[{ text: 'Открыть заявки', url: `${request.nextUrl.origin}/dashboard` }]] },
    })
  } catch (e) {
    const text = String(e)
    if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
      await db.from('telegram_links').delete().eq('user_id', recipientId)
    }
    console.error('telegram notify-status', e)
    return Response.json({ sent: false, reason: 'send_failed' })
  }
  return Response.json({ sent: true })
}
