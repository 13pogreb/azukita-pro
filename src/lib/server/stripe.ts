import { createHmac, timingSafeEqual } from 'node:crypto'

export type StripeSession = {
  id: string; url: string | null; status: string; payment_status: string;
  amount_total: number | null; currency: string | null; mode: string;
  metadata?: Record<string, string>; client_reference_id?: string;
}

export async function stripeSession(path: string, body?: URLSearchParams, idempotencyKey?: string): Promise<StripeSession> {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('Stripe not configured')
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
    body, cache: 'no-store',
  })
  if (!res.ok) throw new Error('Stripe request failed: ' + res.status)
  return await res.json() as StripeSession
}

export function verifyStripeSignature(raw: string, header: string, secret: string, now = Date.now()) {
  const parts = header.split(',').map(part => part.trim())
  const timestamps = parts.filter(part => part.startsWith('t='))
  if (timestamps.length !== 1) return false
  const timestamp = timestamps[0].slice(2)
  if (!/^\d+$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false
  const expected = createHmac('sha256', secret).update(timestamp + '.' + raw).digest()
  return parts.filter(part => /^v1=[a-f0-9]{64}$/i.test(part)).some(part =>
    timingSafeEqual(expected, Buffer.from(part.slice(3), 'hex'))
  )
}

/** Любой запрос к Stripe API (payment_intents, refunds, checkout/sessions/expire). */
export async function stripeApi<T = Record<string, unknown>>(path: string, body?: URLSearchParams, idempotencyKey?: string): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('Stripe not configured')
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}) },
    body, cache: 'no-store',
  })
  const json = (await res.json().catch(() => null)) as T & { error?: { code?: string; message?: string } } | null
  if (!res.ok) {
    // Текст ошибки Stripe (без ключей): нужен, чтобы понять причину отказа
    const err = new Error('Stripe ' + res.status + ': ' + (json?.error?.message || 'request failed').slice(0, 300)) as Error & { code?: string }
    err.code = json?.error?.code
    throw err
  }
  return json as T
}
