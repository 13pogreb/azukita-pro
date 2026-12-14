import type { NextRequest } from 'next/server'
import { roomLink } from '@/lib/eventRooms'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'

// Общий чат комнаты праздника: после нового сообщения остальным участникам приходит в Telegram
// короткое «новое сообщение в комнате» без текста. Не чаще раза в 5 минут одному человеку
// (общий счётчик с обычным чатом). SQL: supabase/event-rooms-team.sql
const COOLDOWN_MS = 5 * 60 * 1000

export async function POST(request: NextRequest) {
  if (!telegramConfigured()) return Response.json({ sent: 0, reason: 'not_configured' })

  const body = await request.json().catch(() => null)
  const messageId = typeof body?.messageId === 'number' ? body.messageId : null
  if (!messageId) return Response.json({ error: 'bad_request' }, { status: 400 })

  // От имени пользователя: сообщение видно ему (он участник) и отправил его он
  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { data: msg } = await supabase
    .from('event_room_messages')
    .select('id, room_id, sender_id, created_at')
    .eq('id', messageId)
    .maybeSingle()
  if (!msg || msg.sender_id !== user.id) return Response.json({ error: 'not_found' }, { status: 404 })
  if (Date.now() - new Date(msg.created_at).getTime() > 10 * 60 * 1000) return Response.json({ sent: 0, reason: 'too_old' })

  const db = adminDb()
  const [{ data: room }, { data: members }] = await Promise.all([
    db.from('event_rooms').select('title').eq('id', msg.room_id).maybeSingle(),
    db.from('event_room_members').select('user_id').eq('room_id', msg.room_id),
  ])
  const recipients = (members || []).map((m) => m.user_id as string).filter((id) => id !== user.id)
  if (!recipients.length) return Response.json({ sent: 0 })

  const now = Date.now()
  const cutoff = new Date(now - COOLDOWN_MS).toISOString()
  // Сначала отмечаем время (защита от двойной отправки), потом шлём
  const { data: claimed } = await db
    .from('telegram_links')
    .update({ last_notified_at: new Date(now).toISOString() })
    .in('user_id', recipients)
    .or(`last_notified_at.is.null,last_notified_at.lt."${cutoff}"`)
    .select('user_id, chat_id')

  const url = roomLink(msg.room_id)
  let sent = 0
  for (const link of claimed || []) {
    try {
      await telegramApi('sendMessage', {
        chat_id: link.chat_id,
        text: `💬 Новое сообщение в общем чате праздника «${room?.title || 'праздник'}».`,
        reply_markup: { inline_keyboard: [[{ text: 'Открыть чат', url }]] },
      })
      sent++
    } catch (e) {
      const text = String(e)
      if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
        await db.from('telegram_links').delete().eq('user_id', link.user_id)
      }
    }
  }
  return Response.json({ sent })
}
