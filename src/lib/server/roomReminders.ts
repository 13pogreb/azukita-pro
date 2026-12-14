import type { SupabaseClient } from '@supabase/supabase-js'
import { roomLink } from '@/lib/eventRooms'
import { telegramApi } from '@/lib/server/telegram'

// Напоминания из комнат праздника (раз в день, вызывается из /api/cron/deal-check).
//   • О празднике: когда до него осталось 30, 7 и 1 день (каждое один раз).
//   • О сроках договорённостей: накануне срока и на следующий день, если пункт не подтверждён обеими сторонами.
// Каждое напоминание отмечается в event_room_reminders, чтобы не отправить дважды. SQL: supabase/event-rooms.sql

type Room = { id: string; title: string; event_date: string | null }
type Item = { id: string; room_id: string; title: string; due_date: string }

const DAY = 86400000
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)

// Порог «за сколько дней»: 30 → между 30 и 8 днями, 7 → между 7 и 2, 1 → завтра или сегодня
function eventBucket(left: number): 30 | 7 | 1 | null {
  if (left < 0 || left > 30) return null
  if (left <= 1) return 1
  if (left <= 7) return 7
  return 30
}

export async function sendRoomReminders(db: SupabaseClient) {
  const now = new Date()
  const todayT = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const today = iso(todayT)
  const tomorrow = iso(todayT + DAY)
  const yesterday = iso(todayT - DAY)

  const [roomsRes, itemsRes] = await Promise.all([
    db.from('event_rooms').select('id, title, event_date').gte('event_date', today).lte('event_date', iso(todayT + 30 * DAY)).limit(1000),
    db
      .from('event_room_items')
      .select('id, room_id, title, due_date, client_ok_at, spec_ok_at')
      .in('due_date', [tomorrow, yesterday])
      .limit(2000),
  ])
  // Таблиц нет — SQL не запущен
  if (roomsRes.error || itemsRes.error) return { sent: 0, reason: 'sql_missing' }

  const items = ((itemsRes.data || []) as (Item & { client_ok_at: string | null; spec_ok_at: string | null })[]).filter(
    (i) => !(i.client_ok_at && i.spec_ok_at)
  )
  const rooms = new Map<string, Room>(((roomsRes.data || []) as Room[]).map((r) => [r.id, r]))
  const extraIds = [...new Set(items.map((i) => i.room_id))].filter((id) => !rooms.has(id))
  if (extraIds.length) {
    const { data } = await db.from('event_rooms').select('id, title, event_date').in('id', extraIds)
    for (const r of (data || []) as Room[]) rooms.set(r.id, r)
  }
  const roomIds = [...rooms.keys()]
  if (roomIds.length === 0) return { sent: 0 }

  const [sentRes, membersRes] = await Promise.all([
    db.from('event_room_reminders').select('room_id, key').in('room_id', roomIds),
    db.from('event_room_members').select('room_id, user_id').in('room_id', roomIds),
  ])
  const sent = new Set((sentRes.data || []).map((s) => `${s.room_id}|${s.key}`))
  const userIds = [...new Set((membersRes.data || []).map((m) => m.user_id as string))]
  const { data: links } = userIds.length
    ? await db.from('telegram_links').select('user_id, chat_id').in('user_id', userIds)
    : { data: [] }
  const chats = new Map((links || []).map((l) => [l.user_id as string, l.chat_id]))

  // Что сказать по каждой комнате
  const lines = new Map<string, string[]>()
  const newKeys: { room_id: string; key: string }[] = []
  const add = (roomId: string, key: string, line: string) => {
    if (sent.has(`${roomId}|${key}`)) return
    lines.set(roomId, [...(lines.get(roomId) || []), line])
    newKeys.push({ room_id: roomId, key })
  }

  for (const r of rooms.values()) {
    if (!r.event_date) continue
    const left = Math.round((Date.parse(r.event_date + 'T00:00:00Z') - todayT) / DAY)
    const b = eventBucket(left)
    if (b) add(r.id, `event:${r.event_date}:${b}`, left <= 0 ? '🎉 Праздник сегодня!' : left === 1 ? '🎉 Праздник уже завтра!' : `🎉 До праздника ${left} дн.`)
  }
  for (const it of items) {
    if (it.due_date === tomorrow) add(it.room_id, `due:${it.id}:${it.due_date}`, `⏰ Завтра срок: ${it.title}`)
    else add(it.room_id, `late:${it.id}:${it.due_date}`, `⚠️ Срок прошёл, пункт не подтверждён: ${it.title}`)
  }

  let count = 0
  for (const [roomId, msg] of lines) {
    const room = rooms.get(roomId)!
    const members = (membersRes.data || []).filter((m) => m.room_id === roomId)
    for (const m of members) {
      const chatId = chats.get(m.user_id as string)
      if (!chatId) continue
      try {
        await telegramApi('sendMessage', {
          chat_id: chatId,
          text: `📋 ${room.title}\n\n${msg.join('\n')}`,
          reply_markup: { inline_keyboard: [[{ text: 'Открыть комнату', url: roomLink(roomId) }]] },
        })
        count++
      } catch (e) {
        const text = String(e)
        if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
          await db.from('telegram_links').delete().eq('user_id', m.user_id)
        }
      }
    }
  }
  if (newKeys.length) await db.from('event_room_reminders').upsert(newKeys)
  return { sent: count, rooms: lines.size }
}

// Картинки-референсы удаляем через 60 дней после праздника: ссылки и смета остаются.
export async function cleanupRoomImages(db: SupabaseClient) {
  const before = new Date(Date.now() - 60 * DAY).toISOString().slice(0, 10)
  const { data: rooms, error } = await db.from('event_rooms').select('id').lt('event_date', before).limit(500)
  if (error || !rooms?.length) return { removed: 0 }
  const { data: docs, error: docsError } = await db
    .from('event_room_docs')
    .select('id, file_path')
    .eq('kind', 'image')
    .in('room_id', rooms.map((r) => r.id))
    .limit(1000)
  if (docsError || !docs?.length) return { removed: 0 }
  const paths = docs.map((d) => d.file_path as string | null).filter((p): p is string => Boolean(p))
  if (paths.length) await db.storage.from('event-rooms').remove(paths)
  await db.from('event_room_docs').delete().in('id', docs.map((d) => d.id))
  return { removed: docs.length }
}
