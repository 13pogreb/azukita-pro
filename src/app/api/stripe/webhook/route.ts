import { adminDb } from '@/lib/server/telegram'
import { verifyStripeSignature, type StripeSession } from '@/lib/server/stripe'
import { DIGITAL_PURPOSE, fulfilDigitalSession } from '@/lib/server/digital'
import { expireTicketSession, fulfilTicketSession } from '@/lib/server/tickets'
import { TICKETS_PURPOSE } from '@/lib/tickets'

export async function POST(request: Request) {
  // Production payments require a separate explicit activation and a live key.
  if (process.env.VERCEL_ENV === 'production' && (process.env.STRIPE_LIVE_ENABLED !== 'true' || !/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || '')))
    return Response.json({ error: 'Оплата пока не активирована.' }, { status: 503 })
  if (process.env.VERCEL_ENV === 'preview' && !/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || ''))
    return Response.json({ error: 'Тестовая оплата не настроена.' }, { status: 503 })
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.STRIPE_SECRET_KEY)
    return Response.json({ error: 'not_configured' }, { status: 503 })
  const raw = await request.text()
  if (!verifyStripeSignature(raw, request.headers.get('stripe-signature') || '', secret))
    return Response.json({ error: 'invalid_signature' }, { status: 400 })
  let event: { type?: string; livemode?: boolean; data?: { object?: StripeSession } }
  try { event = JSON.parse(raw) } catch { return Response.json({ error: 'invalid_json' }, { status: 400 }) }
  if (!event || event.livemode !== /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY))
    return Response.json({ error: 'mode_mismatch' }, { status: 400 })
  // Билеты AZUKITA Tickets: оплата, заморозка до порога, истёкшие сессии
  if (event.data?.object?.metadata?.purpose === TICKETS_PURPOSE) {
    const ts = event.data.object
    try {
      if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
        const ok = await fulfilTicketSession(ts)
        if (!ok) return Response.json({ error: 'tickets_mismatch' }, { status: 400 })
      } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
        await expireTicketSession(ts)
      }
      return Response.json({ received: true })
    } catch {
      return Response.json({ error: 'database_error' }, { status: 500 })
    }
  }
  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded')
    return Response.json({ received: true })
  const s = event.data?.object
  // Owner payments have no marketplace fulfillment. Stripe is the authoritative
  // ledger; the private history retrieves the current Checkout Session state.
  if (s?.metadata?.purpose === 'azukita_owner_pay') {
    if (s.payment_status !== 'paid') return Response.json({ received: true })
    const m = s.metadata
    const base = Number(m.base_cents), vat = Number(m.vat_cents), rate = Number(m.vat_rate)
    if (s.mode !== 'payment' || s.currency !== 'eur' || !m.owner_id ||
        !Number.isSafeInteger(base) || base < 100 || ![21, 10, 4].includes(rate) ||
        vat !== Math.round(base * rate / 100) || s.amount_total !== base + vat)
      return Response.json({ error: 'owner_payment_mismatch' }, { status: 400 })
    return Response.json({ received: true })
  }
  // Цифровые товары AZUKITA Digital: записываем покупку, ссылка открывается покупателю
  if (s?.metadata?.purpose === DIGITAL_PURPOSE) {
    if (s.payment_status !== 'paid') return Response.json({ received: true })
    try {
      const done = await fulfilDigitalSession(s)
      if (!done) return Response.json({ error: 'digital_mismatch' }, { status: 400 })
      return Response.json({ received: true })
    } catch {
      return Response.json({ error: 'database_error' }, { status: 500 })
    }
  }
  if (!s || s.metadata?.purpose !== 'azukita_offer_fee') return Response.json({ received: true })
  if (s.payment_status !== 'paid') return Response.json({ received: true })
  const id = s.metadata.offer_id
  const attempt = s.metadata.attempt_id
  if (!id || !attempt || s.client_reference_id !== id || s.mode !== 'payment' || s.currency !== 'eur')
    return Response.json({ error: 'invalid_session' }, { status: 400 })
  try {
    const db = adminDb()
    const { data: o, error } = await db.from('offers').select('id,status,fee_amount,stripe_attempt_id,stripe_session_id').eq('id', id).maybeSingle()
    if (error) throw error
    if (!o || o.stripe_attempt_id !== attempt || (o.stripe_session_id && o.stripe_session_id !== s.id) || Math.round(Number(o.fee_amount) * 100) !== s.amount_total)
      return Response.json({ error: 'offer_mismatch' }, { status: 409 })
    if (o.status === 'paid') return Response.json({ received: true })
    if (o.status !== 'accepted') return Response.json({ error: 'unexpected_offer_status' }, { status: 409 })
    const { error: updateError } = await db.from('offers').update({ status: 'paid', stripe_session_id: s.id, paid_at: new Date().toISOString() }).eq('id', id).eq('status', 'accepted').eq('stripe_attempt_id', attempt)
    if (updateError) throw updateError
    return Response.json({ received: true })
  } catch {
    return Response.json({ error: 'database_error' }, { status: 500 })
  }
}
