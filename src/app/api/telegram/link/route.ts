import { randomBytes } from 'crypto'
import type { NextRequest } from 'next/server'
import { adminDb, botUsername, ensureWebhook, telegramConfigured, userDb } from '@/lib/server/telegram'

async function currentUserId() {
  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

// Подключён ли Telegram у текущего пользователя
export async function GET() {
  if (!telegramConfigured()) return Response.json({ available: false, linked: false })
  const userId = await currentUserId()
  if (!userId) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const { data } = await adminDb()
    .from('telegram_links')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()
  return Response.json({ available: true, linked: Boolean(data) })
}

// Создаёт одноразовую ссылку t.me/<бот>?start=<код> для привязки
export async function POST(request: NextRequest) {
  if (!telegramConfigured()) return Response.json({ error: 'not_configured' }, { status: 503 })
  const userId = await currentUserId()
  if (!userId) return Response.json({ error: 'unauthorized' }, { status: 401 })

  try {
    await ensureWebhook(request.nextUrl.origin)
    const db = adminDb()
    const token = randomBytes(18).toString('base64url')
    await db.from('telegram_link_tokens').delete().eq('user_id', userId)
    const { error } = await db.from('telegram_link_tokens').insert({ token, user_id: userId })
    if (error) throw error
    const username = await botUsername()
    return Response.json({ url: `https://t.me/${username}?start=${token}` })
  } catch (e) {
    console.error('telegram link', e)
    return Response.json({ error: 'failed' }, { status: 500 })
  }
}

// Отключает уведомления
export async function DELETE() {
  if (!telegramConfigured()) return Response.json({ error: 'not_configured' }, { status: 503 })
  const userId = await currentUserId()
  if (!userId) return Response.json({ error: 'unauthorized' }, { status: 401 })

  await adminDb().from('telegram_links').delete().eq('user_id', userId)
  return Response.json({ linked: false })
}
