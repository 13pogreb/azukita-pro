import type { NextRequest } from 'next/server'
import { adminDb, userDb } from '@/lib/server/telegram'
import { pushConfigured } from '@/lib/server/push'

// Включение и выключение push-уведомлений на этом устройстве.
//   GET    — доступны ли уведомления на сайте (заданы ли ключи)
//   POST   — сохранить подписку устройства за вошедшим пользователем
//   DELETE — удалить подписку устройства

export async function GET() {
  return Response.json({ available: pushConfigured() })
}

async function currentUser() {
  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
}

const isPushEndpoint = (s: unknown): s is string => typeof s === 'string' && s.startsWith('https://') && s.length < 1000
const isKey = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length < 200

export async function POST(request: NextRequest) {
  if (!pushConfigured()) return Response.json({ error: 'not_configured' }, { status: 503 })
  const user = await currentUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => null)
  const endpoint = body?.endpoint
  const p256dh = body?.keys?.p256dh
  const auth = body?.keys?.auth
  if (!isPushEndpoint(endpoint) || !isKey(p256dh) || !isKey(auth)) {
    return Response.json({ error: 'bad_request' }, { status: 400 })
  }

  const { error } = await adminDb()
    .from('push_subscriptions')
    .upsert(
      {
        user_id: user.id,
        endpoint,
        p256dh,
        auth,
        user_agent: (request.headers.get('user-agent') || '').slice(0, 300),
      },
      { onConflict: 'endpoint' }
    )
  if (error) {
    console.error('push subscribe', error)
    return Response.json({ error: 'db_error' }, { status: 500 })
  }
  return Response.json({ ok: true })
}

export async function DELETE(request: NextRequest) {
  if (!pushConfigured()) return Response.json({ ok: true })
  const user = await currentUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!isPushEndpoint(body?.endpoint)) return Response.json({ error: 'bad_request' }, { status: 400 })
  await adminDb().from('push_subscriptions').delete().eq('endpoint', body.endpoint).eq('user_id', user.id)
  return Response.json({ ok: true })
}
