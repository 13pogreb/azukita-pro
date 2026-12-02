import { createHash } from 'crypto'

// Отдельный Telegram-бот для ресторанов (не путать с ботом уведомлений специалистов).
// Нужны переменные окружения в Vercel:
//   RESTAURANTS_BOT_TOKEN     — токен бота от @BotFather
//   SUPABASE_SERVICE_ROLE_KEY — секретный ключ Supabase (уже есть)

export function restaurantBotConfigured() {
  return Boolean(process.env.RESTAURANTS_BOT_TOKEN && process.env.SUPABASE_SERVICE_ROLE_KEY)
}

export function restaurantWebhookSecret() {
  return createHash('sha256')
    .update('azukita-restaurants-webhook:' + (process.env.RESTAURANTS_BOT_TOKEN || ''))
    .digest('hex')
    .slice(0, 48)
}

export async function restaurantBotApi<T = unknown>(method: string, payload: Record<string, unknown> = {}) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.RESTAURANTS_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    cache: 'no-store',
  })
  const json = (await res.json().catch(() => null)) as { ok: boolean; result?: T; description?: string } | null
  if (!json?.ok) throw new Error(`Telegram ${method}: ${json?.description || res.status}`)
  return json.result as T
}

let cachedUsername: string | null = null
export async function restaurantBotUsername() {
  if (!cachedUsername) {
    const me = await restaurantBotApi<{ username: string }>('getMe')
    cachedUsername = me.username
  }
  return cachedUsername
}

export async function ensureRestaurantWebhook(origin: string) {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') return
  if (!origin.startsWith('https://')) return
  await restaurantBotApi('setWebhook', {
    url: `${origin}/api/restaurants/telegram/webhook`,
    secret_token: restaurantWebhookSecret(),
    allowed_updates: ['message', 'callback_query'],
  })
}

export function isGoneChatError(e: unknown) {
  const text = String(e)
  return /blocked|chat not found|kicked|deactivated|not a member|upgraded to a supergroup/i.test(text)
}

export function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
