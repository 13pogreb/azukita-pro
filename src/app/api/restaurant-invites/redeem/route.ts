import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'
import { tokenHash, validInviteToken } from '@/lib/server/restaurantInvites'
import { roleKeyboard } from '@/lib/telegramMenus'

export async function POST(request: NextRequest) {
  if (!telegramConfigured()) return Response.json({ error: 'not_configured' }, { status: 503 })
  const sessionDb = await userDb()
  const { data: { user } } = await sessionDb.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!validInviteToken(body?.claim)) return Response.json({ error: 'invalid' }, { status: 400 })

  const db = adminDb()
  const { data, error } = await db.rpc('redeem_restaurant_invite', {
    p_claim_hash: tokenHash(body.claim), p_user_id: user.id,
  })
  if (error) {
    console.error('restaurant invite redeem', error)
    return Response.json({ error: 'redeem_failed' }, { status: 500 })
  }
  if (data !== 'redeemed' && data !== 'already_redeemed') return Response.json({ error: data }, { status: 409 })
  // Role and link have committed; failure to send an acknowledgement must not roll back or retry the invitation.
  const { data: link } = await db.from('telegram_links').select('chat_id').eq('user_id', user.id).maybeSingle()
  if (link?.chat_id) await telegramApi('sendMessage', {
    chat_id: link.chat_id, text: '✅ Ресторан подключён к AZUKITA PRO. Ваше меню ресторана:', reply_markup: roleKeyboard('restaurant'),
  }).catch(() => {})
  return Response.json({ ok: true })
}
