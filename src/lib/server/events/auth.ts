import { timingSafeEqual } from 'node:crypto'
import { adminDb, userDb } from '@/lib/server/telegram'

/** Проверка на сервере: запрос пришёл от вошедшего администратора. */
export async function requireAdmin(): Promise<{ userId: string } | Response> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ error: 'not_configured' }, { status: 503 })
  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { data: isAdmin } = await supabase.rpc('is_current_user_admin')
  if (isAdmin !== true) return Response.json({ error: 'forbidden' }, { status: 403 })
  return { userId: user.id }
}

/** Проверка секрета для фоновых задач (Vercel Cron присылает его в заголовке Authorization). */
export function cronAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false
  const got = Buffer.from(request.headers.get('authorization') || '')
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

export { adminDb }
