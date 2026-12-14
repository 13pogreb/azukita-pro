import type { SupabaseClient } from '@supabase/supabase-js'
import { roomLink } from '@/lib/eventRooms'
import { telegramApi } from '@/lib/server/telegram'
import {
  alreadyReminded, itemRecipients, recipientReminderKey, sendAndRecord,
  type ReminderItem, type ReminderLine, type ReminderMember,
} from '@/lib/server/roomReminderPolicy'

// Daily: event reminders for all linked room members; deadlines only for the pending side,
// with owner escalation for overdue items. A key is recorded per recipient only after Telegram accepts the send.
// Legacy room-wide keys are respected; no migration is required.
type Room = { id: string; title: string; event_date: string | null }

const DAY = 86400000
const OVERDUE_RETRY_DAYS = 14
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)

// 30 → 30–8 days, 7 → 7–2 days, 1 → tomorrow or today.
function eventBucket(left: number): 30 | 7 | 1 | null {
  if (left < 0 || left > 30) return null
  if (left <= 1) return 1
  if (left <= 7) return 7
  return 30
}

function chunks<T>(values: T[], size: number): T[][] {
  const result: T[][] = []
  for (let i = 0; i < values.length; i += size) result.push(values.slice(i, i + size))
  return result
}

export async function sendRoomReminders(db: SupabaseClient) {
  const now = new Date()
  const todayT = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const today = iso(todayT)
  const tomorrow = iso(todayT + DAY)
  const oldestOverdue = iso(todayT - OVERDUE_RETRY_DAYS * DAY)

  const [roomsRes, itemsRes] = await Promise.all([
    db.from('event_rooms').select('id, title, event_date').gte('event_date', today).lte('event_date', iso(todayT + 30 * DAY)).limit(1000),
    db.from('event_room_items')
      .select('id, room_id, title, due_date, assignee_id, client_ok_at, spec_ok_at, spec_ok_by')
      .gte('due_date', oldestOverdue)
      .lte('due_date', tomorrow)
      .neq('due_date', today)
      .or('client_ok_at.is.null,spec_ok_at.is.null')
      .limit(2000),
  ])
  if (roomsRes.error || itemsRes.error) return { sent: 0, reason: 'db_error' }

  const items = (itemsRes.data || []) as ReminderItem[]
  const rooms = new Map<string, Room>(((roomsRes.data || []) as Room[]).map((r) => [r.id, r]))
  const extraIds = [...new Set(items.map((i) => i.room_id))].filter((id) => !rooms.has(id))
  for (const ids of chunks(extraIds, 50)) {
    const { data, error } = await db.from('event_rooms').select('id, title, event_date').in('id', ids)
    if (error) return { sent: 0, reason: 'db_error' }
    for (const r of (data || []) as Room[]) rooms.set(r.id, r)
  }
  const roomIds = [...rooms.keys()]
  if (roomIds.length === 0) return { sent: 0 }

  // Read all relevant history/members, not just the first default Supabase page.
  // Never send when deduplication history or membership could not be loaded.
  const sent = new Set<string>()
  const membersByRoom = new Map<string, ReminderMember[]>()
  const userIds = new Set<string>()
  const PAGE = 500
  for (const ids of chunks(roomIds, 50)) {
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await db.from('event_room_reminders').select('room_id, key')
        .in('room_id', ids).order('room_id').order('key').range(offset, offset + PAGE - 1)
      if (error) return { sent: 0, reason: 'db_error' }
      for (const row of data || []) sent.add(`${row.room_id}|${row.key}`)
      if ((data || []).length < PAGE) break
    }
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await db.from('event_room_members').select('room_id, user_id, role')
        .in('room_id', ids).order('room_id').order('user_id').range(offset, offset + PAGE - 1)
      if (error) return { sent: 0, reason: 'db_error' }
      for (const member of (data || []) as ReminderMember[]) {
        const list = membersByRoom.get(member.room_id) || []
        list.push(member)
        membersByRoom.set(member.room_id, list)
        userIds.add(member.user_id)
      }
      if ((data || []).length < PAGE) break
    }
  }
  const chats = new Map<string, number>()
  for (const ids of chunks([...userIds], 100)) {
    const { data, error } = await db.from('telegram_links').select('user_id, chat_id').in('user_id', ids)
    if (error) return { sent: 0, reason: 'db_error' }
    for (const row of data || []) chats.set(row.user_id, row.chat_id)
  }

  // Each room/recipient gets only the lines intended for them.
  const pending = new Map<string, Map<string, ReminderLine[]>>()
  const add = (roomId: string, userId: string, key: string, text: string) => {
    if (alreadyReminded(sent, roomId, key, userId)) return
    const recipients = pending.get(roomId) || new Map<string, ReminderLine[]>()
    const lines = recipients.get(userId) || []
    const personalKey = recipientReminderKey(key, userId)
    if (!lines.some((line) => line.key === personalKey)) lines.push({ key: personalKey, text })
    recipients.set(userId, lines)
    pending.set(roomId, recipients)
  }

  for (const room of rooms.values()) {
    if (!room.event_date) continue
    const left = Math.round((Date.parse(room.event_date + 'T00:00:00Z') - todayT) / DAY)
    const bucket = eventBucket(left)
    if (!bucket) continue
    const line = left === 0 ? '🎉 Праздник сегодня!' : left === 1 ? '🎉 Праздник уже завтра!' : `🎉 До праздника ${left} дн.`
    for (const member of membersByRoom.get(room.id) || []) {
      add(room.id, member.user_id, `event:${room.event_date}:${bucket}`, line)
    }
  }
  for (const item of items) {
    if (!rooms.has(item.room_id)) continue
    const overdue = item.due_date < today
    if (!overdue && item.due_date !== tomorrow) continue
    const key = `${overdue ? 'late' : 'due'}:${item.id}:${item.due_date}`
    const line = overdue ? `⚠️ Срок прошёл, пункт не подтверждён: ${item.title}` : `⏰ Завтра срок: ${item.title}`
    for (const userId of itemRecipients(item, membersByRoom.get(item.room_id) || [], overdue)) {
      add(item.room_id, userId, key, line)
    }
  }

  let count = 0
  let recordErrors = 0
  for (const [roomId, recipients] of pending) {
    const room = rooms.get(roomId)!
    const header = `📋 ${room.title}\n\n`
    for (const [userId, lines] of recipients) {
      const chatId = chats.get(userId)
      if (!chatId) continue
      // Telegram text limit is 4096 characters; split long lists and record each successful batch.
      const batches: ReminderLine[][] = []
      let batch: ReminderLine[] = []
      let length = header.length
      for (const line of lines) {
        if (batch.length && length + line.text.length + 1 > 3500) {
          batches.push(batch)
          batch = []
          length = header.length
        }
        batch.push(line)
        length += line.text.length + 1
      }
      if (batch.length) batches.push(batch)
      for (const part of batches) {
        let delivered = false
        try {
          await sendAndRecord(
            async () => {
              await telegramApi('sendMessage', {
                chat_id: chatId,
                text: header + part.map((line) => line.text).join('\n'),
                reply_markup: { inline_keyboard: [[{ text: 'Открыть комнату', url: roomLink(roomId) }]] },
              })
              delivered = true
              count++
            },
            async () => {
              const { error } = await db.from('event_room_reminders').upsert(
                part.map((line) => ({ room_id: roomId, key: line.key })),
                { onConflict: 'room_id,key' }
              )
              if (error) throw error
            }
          )
        } catch (e) {
          if (delivered) {
            recordErrors++
            console.error('room reminder delivery recorded unsuccessfully', e)
          } else {
            // Keep the existing behavior for invalid Telegram links; never mark failed sends as delivered.
            const text = String(e)
            if (text.includes('blocked') || text.includes('chat not found') || text.includes('deactivated')) {
              await db.from('telegram_links').delete().eq('user_id', userId).eq('chat_id', chatId)
              break
            }
          }
        }
      }
    }
  }
  return { sent: count, rooms: pending.size, recordErrors }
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
