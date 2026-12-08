import { userDb } from '@/lib/server/telegram'
import { SITE_URL } from '@/lib/site'

export const purpose = 'azukita_owner_pay'
export async function ownerAllowed() {
  const owner = process.env.AZUKITA_PAY_OWNER_ID
  if (!owner) return false
  const db = await userDb()
  const { data: { user } } = await db.auth.getUser()
  return !!user && user.id === owner
}
export function configured() {
  const key = process.env.STRIPE_SECRET_KEY || ''
  return process.env.AZUKITA_PAY_ENABLED === 'true' &&
    !!process.env.STRIPE_WEBHOOK_SECRET &&
    (process.env.VERCEL_ENV === 'production'
      ? process.env.STRIPE_LIVE_ENABLED === 'true' && /^(rk|sk)_live_/.test(key)
      : /^(rk|sk)_test_/.test(key))
}
export function origin() {
  return process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
    ? 'https://' + process.env.VERCEL_URL : SITE_URL
}
export function calculate(base: unknown, rate: unknown) {
  if (typeof base !== 'string' || !/^\d{1,5}(\.\d{1,2})?$/.test(base) || (rate !== 21 && rate !== 10 && rate !== 4)) return null
  const cents = Math.round(Number(base) * 100)
  if (cents < 100 || cents > 9999999) return null
  const vat = Math.round(cents * rate / 100)
  return { cents, vat, total: cents + vat, rate }
}
export function money(cents: number) { return (cents / 100).toFixed(2) }
