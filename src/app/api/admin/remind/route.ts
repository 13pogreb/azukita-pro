import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'

// Кнопка «Напомнить» в CRM: администратор отправляет специалисту (или клиенту) сообщение в Telegram.
export async function POST(request: NextRequest) {
  if (!telegramConfigured()) return Response.json({ sent: false, reason: 'not_configured' })

  const body = await request.json().catch(() => null)
  const requestId = typeof body?.requestId === 'string' ? body.requestId : null
  const target = body?.target === 'client' ? 'client' : 'specialist'
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 1500) : ''
  if (!requestId || !text) return Response.json({ error: 'bad_request' }, { status: 400 })

  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { data: isAdmin } = await supabase.rpc('is_current_user_admin')
  if (isAdmin !== true) return Response.json({ error: 'forbidden' }, { status: 403 })

  const db = adminDb()
  const { data: req } = await db
    .from('requests')
    .select('id, client_id, specialist_id')
    .eq('id', requestId)
    .maybeSingle()
  if (!req) return Response.json({ error: 'not_found' }, { status: 404 })

  const recipientId = target === 'client' ? req.client_id : req.specialist_id
  if (!recipientId) return Response.json({ sent: false, reason: 'no_recipient' })

  const { data: link } = await db.from('telegram_links').select('chat_id').eq('user_id', recipientId).maybeSingle()
  if (!link) return Response.json({ sent: false, reason: 'not_linked' })

  try {
    await telegramApi('sendMessage', {
      chat_id: link.chat_id,
      text: `📌 Сообщение от администратора AZUKITA PRO:\n\n${text}`,
      reply_markup: { inline_keyboard: [[{ text: 'Открыть заявки', url: `${request.nextUrl.origin}/dashboard` }]] },
    })
  } catch (e) {
    console.error('admin remind', e)
    return Response.json({ sent: false, reason: 'send_failed' })
  }

  await db
    .from('request_crm')
    .upsert({ request_id: requestId, last_reminded_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: 'request_id' })

  return Response.json({ sent: true })
}
