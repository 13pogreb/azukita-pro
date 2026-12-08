import { sendNotification, WebPushError, type PushSubscription } from 'web-push'
import type { SupabaseClient } from '@supabase/supabase-js'

// Push-уведомления на телефон и компьютер. Работает только на сервере.
// Нужны переменные окружения (Vercel → Settings → Environment Variables):
//   NEXT_PUBLIC_VAPID_PUBLIC_KEY — открытый ключ (его же знает браузер)
//   VAPID_PRIVATE_KEY            — секретный ключ
//   SUPABASE_SERVICE_ROLE_KEY    — уже есть для Telegram
// Ключи создаются один раз командой: npx web-push generate-vapid-keys

export type PushMessage = {
  title: string
  body: string
  // Куда ведёт нажатие на уведомление, путь на сайте: '/dashboard'
  url: string
  // Уведомления с одинаковым tag заменяют друг друга, а не копятся
  tag?: string
}

export function pushConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY
  )
}

const vapidDetails = () => ({
  subject: process.env.VAPID_SUBJECT || 'https://azukita.pro',
  publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  privateKey: process.env.VAPID_PRIVATE_KEY!,
})

type Row = { id: string; endpoint: string; p256dh: string; auth: string }

// Отправляет уведомление на все устройства указанных людей.
// cooldownMs: не чаще одного уведомления на устройство за это время (для чата).
// Никогда не бросает ошибку: уведомление не должно ломать основное действие.
export async function sendPush(
  db: SupabaseClient,
  userIds: string[],
  message: PushMessage,
  opts: { cooldownMs?: number } = {}
): Promise<number> {
  if (!pushConfigured() || !userIds.length) return 0
  try {
    let rows: Row[] | null
    if (opts.cooldownMs) {
      // Сначала отмечаем время (защита от двойной отправки), потом шлём
      const cutoff = new Date(Date.now() - opts.cooldownMs).toISOString()
      const { data } = await db
        .from('push_subscriptions')
        .update({ last_notified_at: new Date().toISOString() })
        .in('user_id', userIds)
        .or(`last_notified_at.is.null,last_notified_at.lt."${cutoff}"`)
        .select('id, endpoint, p256dh, auth')
      rows = data
    } else {
      const { data } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').in('user_id', userIds)
      rows = data
    }
    if (!rows?.length) return 0

    const payload = JSON.stringify(message)
    const results = await Promise.all(
      rows.map(async (row) => {
        const sub: PushSubscription = { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }
        try {
          await sendNotification(sub, payload, { vapidDetails: vapidDetails(), TTL: 24 * 60 * 60, urgency: 'high' })
          return 1
        } catch (e) {
          // 404/410: человек отключил уведомления или удалил приложение — убираем устройство
          if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) {
            await db.from('push_subscriptions').delete().eq('id', row.id)
          } else {
            console.error('push send', e)
          }
          return 0
        }
      })
    )
    return results.reduce<number>((a, b) => a + b, 0)
  } catch (e) {
    console.error('push', e)
    return 0
  }
}
