import type { NextRequest } from 'next/server'
import { adminDb, botUsername, ensureWebhook, telegramConfigured, userDb } from '@/lib/server/telegram'
import { inviteToken, tokenHash } from '@/lib/server/restaurantInvites'
import { SITE_URL } from '@/lib/site'

export async function POST(request: NextRequest) {
  const db = await userDb()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const { data: admin } = await db.rpc('is_current_user_admin')
  if (admin !== true) return Response.json({ error: 'forbidden' }, { status: 403 })
  if (!telegramConfigured()) return Response.json({ error: 'not_configured' }, { status: 503 })
  const body = await request.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 120) return Response.json({ error: 'invalid_name' }, { status: 400 })
  try {
    await ensureWebhook(SITE_URL)
    const username = await botUsername()
    const token = inviteToken()
    const expiresAt = new Date(Date.now() + 72 * 3600_000).toISOString()
    const { error } = await adminDb().from('restaurant_invites').insert({
      token_hash: tokenHash(token), restaurant_name: name, created_by: user.id, expires_at: expiresAt,
    })
    if (error) throw error
    return Response.json({ url: `https://t.me/${username}?start=r_${token}`, expiresAt })
  } catch (e) {
    console.error('restaurant invite create', e)
    return Response.json({ error: 'invite_create_failed' }, { status: 500 })
  }
}
