import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'
import { pushConfigured, sendPush } from '@/lib/server/push'

// Вызывается сайтом сразу после «Предложить сотрудничество» в клубе AZUKITA PRO.
// Получателю уходит только факт и имя коллеги, сам текст он читает в кабинете.
export async function POST(request: NextRequest) {
  if (!telegramConfigured() && !pushConfigured()) return Response.json({ sent: false, reason: 'not_configured' })

  const body = await request.json().catch(() => null)
  const toId = typeof body?.toId === 'string' ? body.toId : null
  if (!toId) return Response.json({ error: 'bad_request' }, { status: 400 })

  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  // Проверяем, что предложение действительно только что отправлено
  const { data: req } = await supabase
    .from('pro_collab_requests')
    .select('id, created_at')
    .eq('from_id', user.id)
    .eq('to_id', toId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!req || Date.now() - new Date(req.created_at).getTime() > 10 * 60 * 1000) {
    return Response.json({ sent: false, reason: 'not_fresh' })
  }

  const db = adminDb()

  // Push на телефон: независимо от того, подключён ли Telegram
  const pushed = await sendPush(db, [toId], {
    title: '🤝 Предложение сотрудничества',
    body: 'Коллега из клуба AZUKITA PRO предлагает вам сотрудничество.',
    url: '/dashboard/pro',
    tag: `collab-${req.id}`,
  })
  if (!telegramConfigured()) return Response.json({ sent: pushed > 0, push: pushed })
  const [{ data: link }, { data: from }] = await Promise.all([
    db.from('telegram_links').select('chat_id').eq('user_id', toId).maybeSingle(),
    db.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
  ])
  if (!link) return Response.json({ sent: false, reason: 'not_linked' })

  try {
    await telegramApi('sendMessage', {
      chat_id: link.chat_id,
      text: `🤝 ${from?.full_name || 'Участник клуба'} предлагает вам сотрудничество в AZUKITA PRO.\n\nОткройте PRO-клуб в кабинете, чтобы прочитать предложение.`,
      reply_markup: { inline_keyboard: [[{ text: 'Открыть PRO-клуб', url: `${request.nextUrl.origin}/dashboard/pro` }]] },
    })
  } catch (e) {
    const text = String(e)
    if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
      await db.from('telegram_links').delete().eq('user_id', toId)
    }
    console.error('telegram notify-collab', e)
    return Response.json({ sent: false, reason: 'send_failed' })
  }
  return Response.json({ sent: true })
}
