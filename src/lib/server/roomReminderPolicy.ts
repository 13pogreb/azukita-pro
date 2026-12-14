// Pure recipient and delivery policy for scheduled event-room reminders.
export type ReminderMember = { room_id: string; user_id: string; role: 'owner' | 'client' | 'specialist' }

export type ReminderItem = {
  id: string
  room_id: string
  title: string
  due_date: string
  assignee_id: string | null
  client_ok_at: string | null
  spec_ok_at: string | null
  spec_ok_by: string | null
}

// Deadline messages address only the side that still needs to confirm.
// For overdue items, notify the owner for coordination, unless they already confirmed
// the item as specialist themselves or are its assignee and the specialist side is confirmed.
export function itemRecipients(item: ReminderItem, members: ReminderMember[], overdue: boolean): string[] {
  if (item.client_ok_at && item.spec_ok_at) return []
  const roomMembers = members.filter((member) => member.room_id === item.room_id)
  const recipients = new Set<string>()
  for (const member of roomMembers) {
    if (member.role === 'client' && !item.client_ok_at) recipients.add(member.user_id)
    if ((member.role === 'owner' || member.role === 'specialist') &&
        member.user_id === item.assignee_id && !item.spec_ok_at) {
      recipients.add(member.user_id)
    }
    if (overdue && member.role === 'owner' &&
        !(item.spec_ok_at && (member.user_id === item.assignee_id || member.user_id === item.spec_ok_by))) {
      recipients.add(member.user_id)
    }
  }
  return [...recipients]
}

// Reuse the existing (room_id, key) primary key. Keep event: prefix for the SQL date reset.
export const recipientReminderKey = (key: string, userId: string) => `${key}:user:${userId}`

export function alreadyReminded(sent: Set<string>, roomId: string, key: string, userId: string): boolean {
  // Legacy keys do not say who received the message. Respect them to avoid re-sending old broadcasts.
  return sent.has(`${roomId}|${key}`) || sent.has(`${roomId}|${recipientReminderKey(key, userId)}`)
}

export type ReminderLine = { key: string; text: string }

// A resolved Telegram send means API acceptance, not proof that the user read the message.
export async function sendAndRecord(
  send: () => Promise<unknown>,
  record: () => Promise<unknown>
): Promise<void> {
  await send()
  await record()
}
