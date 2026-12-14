import { createHash, randomBytes } from 'crypto'
import { adminDb } from '@/lib/server/telegram'
import { SITE_URL } from '@/lib/site'

export const inviteToken = () => randomBytes(24).toString('base64url')
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex')
export const validInviteToken = (token: unknown): token is string =>
  typeof token === 'string' && /^[A-Za-z0-9_-]{32}$/.test(token)

export async function claimRestaurantInvite(token: string, chatId: number) {
  if (!validInviteToken(token) || !Number.isSafeInteger(chatId) || chatId <= 0) return null
  const claim = inviteToken()
  const { data, error } = await adminDb().rpc('claim_restaurant_invite', {
    p_token_hash: tokenHash(token), p_chat_id: chatId, p_claim_hash: tokenHash(claim),
  })
  if (error) throw error
  if (data !== true) return null
  return `${SITE_URL}/restaurant/join#${claim}`
}
