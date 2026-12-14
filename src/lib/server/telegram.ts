import { createHash } from 'crypto'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'

// Все функции этого файла работают только на сервере (Vercel).
// Нужны переменные окружения:
//   TELEGRAM_BOT_TOKEN        — токен бота от @BotFather
//   SUPABASE_SERVICE_ROLE_KEY — секретный ключ Supabase (service_role / secret)

export function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// Секрет, по которому мы узнаём, что запрос на /api/telegram/webhook пришёл от Telegram.
// Выводится из токена бота, чтобы не заводить ещё одну переменную.
export function webhookSecret() {
  return createHash('sha256')
    .update('azukita-telegram-webhook:' + (process.env.TELEGRAM_BOT_TOKEN || ''))
    .digest('hex')
    .slice(0, 48)
}

export async function telegramApi<T = unknown>(method: string, payload: Record<string, unknown> = {}) {
  const res = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    cache: 'no-store',
  })
  const json = (await res.json().catch(() => null)) as { ok: boolean; result?: T; description?: string } | null
  if (!json?.ok) throw new Error(`Telegram ${method}: ${json?.description || res.status}`)
  return json.result as T
}

let cachedBotUsername: string | null = null
export async function botUsername() {
  if (!cachedBotUsername) {
    const me = await telegramApi<{ username: string }>('getMe')
    cachedBotUsername = me.username
  }
  return cachedBotUsername
}

// Регистрирует адрес вебхука у Telegram (только на основном сайте).
export async function ensureWebhook(origin: string) {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') return
  if (!origin.startsWith('https://')) return
  // Ставим каждый раз: это дёшево и заодно обновляет секрет, если токен бота перевыпустили
  await telegramApi('setWebhook', {
    url: `${origin}/api/telegram/webhook`,
    secret_token: webhookSecret(),
    allowed_updates: ['message', 'callback_query'],
  })
  // Меню команд бота (кнопка «Меню» в Telegram)
  await telegramApi('setMyCommands', {
    commands: [
      { command: 'menu', description: 'Открыть меню' },
      { command: 'points', description: '💎 Мои баллы' },
      { command: 'stop', description: 'Отключить уведомления' },
    ],
  }).catch(() => {})
}

// Клиент с полными правами — только для сервера, никогда не отдаётся в браузер.
export function adminDb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// Клиент от имени вошедшего пользователя (по cookie), с обычными правами (RLS).
export async function userDb() {
  const cookieStore = await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // в обработчиках без ответа cookie обновит middleware
        }
      },
    },
  })
}
