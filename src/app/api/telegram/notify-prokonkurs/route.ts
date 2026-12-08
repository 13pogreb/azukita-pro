import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'
import { pushConfigured, sendPush } from '@/lib/server/push'

const COOLDOWN_MS = 5 * 60 * 1000
const FRESH_MS = 10 * 60 * 1000

// {s} — название раздела: «ProKonkurs» или «Курсы для специалистов»
const TEXTS = {
  new_order: '🛒 У вас новый заказ в разделе {s} на сайте AZUKITA PRO!\n\nОткройте заказ и напишите покупателю, как принять оплату.',
  payment_sent: '💸 Покупатель отметил оплату заказа в разделе {s}.\n\nПроверьте поступление и нажмите «Оплата получена».',
  paid: '✅ Автор подтвердил оплату. Доступ по вашему заказу в разделе {s} уже открыт!',
  cancelled: '❌ Заказ в разделе {s} отменён.',
  message: '🔔 У вас новое сообщение по заказу в разделе {s} на сайте AZUKITA PRO.',
} as const
type Event = keyof typeof TEXTS

// Вызывается сайтом после действий в заказе ProKonkurs. Уведомляет вторую сторону в Telegram.
export async function POST(request: NextRequest) {
  if (!telegramConfigured() && !pushConfigured()) return Response.json({ sent: false, reason: 'not_configured' })

  const body = await request.json().catch(() => null)
  const orderId = typeof body?.orderId === 'string' ? body.orderId : null
  const event = typeof body?.event === 'string' && body.event in TEXTS ? (body.event as Event) : null
  if (!orderId || !event) return Response.json({ error: 'bad_request' }, { status: 400 })

  // От имени пользователя: заказ виден, только если он его участник
  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { data: order } = await supabase
    .from('pk_orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle()
  if (!order || ![order.buyer_id, order.seller_id].includes(user.id)) {
    return Response.json({ error: 'not_found' }, { status: 404 })
  }

  // Проверяем, что событие действительно только что произошло
  const fresh = (t: string | null) => Boolean(t) && Date.now() - new Date(t as string).getTime() < FRESH_MS
  const ok =
    (event === 'new_order' && user.id === order.buyer_id && fresh(order.created_at)) ||
    (event === 'payment_sent' && user.id === order.buyer_id && order.status === 'payment_sent' && fresh(order.payment_sent_at)) ||
    (event === 'paid' && user.id === order.seller_id && order.status === 'paid' && fresh(order.paid_at)) ||
    (event === 'cancelled' && order.status === 'cancelled' && fresh(order.cancelled_at)) ||
    event === 'message'
  if (!ok) return Response.json({ sent: false, reason: 'not_fresh' })

  if (event === 'message') {
    const { data: last } = await supabase
      .from('pk_messages')
      .select('created_at')
      .eq('order_id', orderId)
      .eq('sender_id', user.id)
      .eq('is_system', false)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (!last || !fresh(last.created_at)) return Response.json({ sent: false, reason: 'not_fresh' })
  }

  const isCourse = order.product_kind === 'course'
  const recipientId = user.id === order.buyer_id ? order.seller_id : order.buyer_id
  const db = adminDb()

  // Push на телефон: независимо от того, подключён ли Telegram
  const pushText = TEXTS[event].replace('{s}', isCourse ? '«Курсы для специалистов»' : 'ProKonkurs')
  const pushed = await sendPush(
    db,
    [recipientId],
    {
      title: isCourse ? 'Курсы AZUKITA' : 'ProKonkurs',
      body: pushText.split('\n')[0],
      url: `/${isCourse ? 'courses' : 'prokonkurs'}/order/${order.id}`,
      tag: `order-${order.id}`,
    },
    event === 'message' ? { cooldownMs: COOLDOWN_MS } : {}
  )
  if (!telegramConfigured()) return Response.json({ sent: pushed > 0, push: pushed })
  const { data: link } = await db
    .from('telegram_links')
    .select('chat_id, last_notified_at')
    .eq('user_id', recipientId)
    .maybeSingle()
  if (!link) return Response.json({ sent: false, reason: 'not_linked' })

  const now = Date.now()
  if (event === 'message') {
    // Пауза между уведомлениями о сообщениях, чтобы не засыпать человека
    const { data: claimed } = await db
      .from('telegram_links')
      .update({ last_notified_at: new Date(now).toISOString() })
      .eq('user_id', recipientId)
      .or(`last_notified_at.is.null,last_notified_at.lt."${new Date(now - COOLDOWN_MS).toISOString()}"`)
      .select('user_id')
    if (!claimed?.length) return Response.json({ sent: false, reason: 'cooldown' })
  } else {
    await db.from('telegram_links').update({ last_notified_at: new Date(now).toISOString() }).eq('user_id', recipientId)
  }

  try {
    await telegramApi('sendMessage', {
      chat_id: link.chat_id,
      text: TEXTS[event].replace('{s}', isCourse ? '«Курсы для специалистов»' : 'ProKonkurs'),
      reply_markup: {
        inline_keyboard: [
          [{ text: 'Открыть заказ', url: `${request.nextUrl.origin}/${isCourse ? 'courses' : 'prokonkurs'}/order/${order.id}` }],
        ],
      },
    })
  } catch (e) {
    const text = String(e)
    if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
      await db.from('telegram_links').delete().eq('user_id', recipientId)
    }
    console.error('telegram notify-prokonkurs', e)
    return Response.json({ sent: false, reason: 'send_failed' })
  }
  return Response.json({ sent: true })
}
