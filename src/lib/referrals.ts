// Реферальная ссылка специалиста и «свои клиенты» без комиссии. Правила в базе: supabase/referrals.sql

export const REF_COOKIE = 'azukita_ref'
export const REF_COOKIE_DAYS = 60

export function isUuid(s: string | null | undefined): s is string {
  return Boolean(s && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))
}

// Личная ссылка специалиста
export function referralLink(specialistId: string, origin: string) {
  return `${origin.replace(/\/$/, '')}/r/${specialistId}`
}

// id специалиста, по чьей ссылке пришёл гость (из cookie), или null
export function readRefCookie(): string | null {
  if (typeof document === 'undefined') return null
  const m = document.cookie.match(new RegExp(`(?:^|; )${REF_COOKIE}=([^;]+)`))
  const v = m ? decodeURIComponent(m[1]) : null
  return isUuid(v) ? v : null
}

export type Referral = { client_id: string; specialist_id: string; created_at: string }

// Ключ пары «клиент + специалист»
export const pairKey = (clientId: string | null | undefined, specialistId: string) => `${clientId || ''}:${specialistId}`
