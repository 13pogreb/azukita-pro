import { userDb, adminDb } from '@/lib/server/telegram'
import { stripeSession } from '@/lib/server/stripe'
import { SITE_URL } from '@/lib/site'

export async function POST(request: Request) {
  // Production payments require a separate explicit activation and a live key.
  if (process.env.VERCEL_ENV === 'production' && (process.env.STRIPE_LIVE_ENABLED !== 'true' || !/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || '')))
    return Response.json({ error: 'Оплата пока не активирована.' }, { status: 503 })
  if (process.env.VERCEL_ENV === 'preview' && !/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || ''))
    return Response.json({ error: 'Тестовая оплата не настроена.' }, { status: 503 })
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET || !process.env.SUPABASE_SERVICE_ROLE_KEY)
    return Response.json({ error: 'Оплата пока не настроена.' }, { status: 503 })
  const body = await request.json().catch(() => null)
  const id = body?.offerId
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
    return Response.json({ error: 'Некорректное предложение.' }, { status: 400 })
  const userClient = await userDb()
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return Response.json({ error: 'Войдите в аккаунт.' }, { status: 401 })
  try {
    const db = adminDb()
    const { data: offer, error: lookupError } = await db.from('offers').select('*').eq('id', id).eq('client_id', user.id).maybeSingle()
    if (lookupError) throw lookupError
    if (!offer) return Response.json({ error: 'Предложение не найдено.' }, { status: 404 })
    const site = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : SITE_URL
    const success = site + '/dashboard/payment-result?offer=' + id
    if (offer.status === 'paid') return Response.json({ url: success })
    const cents = Math.round(Number(offer.fee_amount) * 100)
    if (!Number.isSafeInteger(cents) || cents < 1000 || cents > 99999999)
      return Response.json({ error: 'Сумма сбора вне допустимого диапазона Stripe.' }, { status: 400 })
    const { error: acceptError } = await userClient.rpc('accept_offer', { p_offer: id })
    if (acceptError) return Response.json({ error: 'Предложение больше недоступно.' }, { status: 409 })
    let previous: string | null = null
    if (offer.stripe_session_id) {
      const existing = await stripeSession('/' + encodeURIComponent(offer.stripe_session_id))
      if (existing.payment_status === 'paid' || existing.status === 'complete') return Response.json({ url: success })
      if (existing.status === 'open' && existing.url) return Response.json({ url: existing.url })
      if (existing.status !== 'expired') throw new Error('Unexpected checkout state')
      previous = existing.id
    }
    const { data: reserved, error: reserveError } = await db.rpc('reserve_offer_checkout', { p_offer: id, p_previous: previous })
    if (reserveError || !reserved) throw reserveError || new Error('Checkout reservation failed')
    const o = Array.isArray(reserved) ? reserved[0] : reserved
    if (!o?.stripe_attempt_id) throw new Error('Missing attempt')
    if (o.stripe_session_id) {
      const existing = await stripeSession('/' + encodeURIComponent(o.stripe_session_id))
      if (existing.status === 'open' && existing.url) return Response.json({ url: existing.url })
      if (existing.status === 'complete') return Response.json({ url: success })
      return Response.json({ error: 'Попробуйте снова.' }, { status: 409 })
    }
    // Never reuse an unknown attempt beyond Stripe's idempotency retention period.
    if (Date.now() - new Date(o.stripe_attempt_at).getTime() > 23 * 3600000)
      return Response.json({ error: 'Нужна проверка предыдущей попытки оплаты. Обратитесь в поддержку.' }, { status: 409 })
    const params = new URLSearchParams({
      mode: 'payment',
      'line_items[0][price_data][currency]': 'eur',
      'line_items[0][price_data][unit_amount]': String(cents),
      'line_items[0][price_data][product_data][name]': 'Сервисный сбор AZUKITA',
      'line_items[0][quantity]': '1',
      client_reference_id: id,
      'metadata[offer_id]': id,
      'metadata[attempt_id]': o.stripe_attempt_id,
      'metadata[purpose]': 'azukita_offer_fee',
      success_url: success,
      cancel_url: site + '/dashboard/payment-result?offer=' + id + '&cancelled=1',
    })
    const session = await stripeSession('', params, 'azukita-offer-' + o.stripe_attempt_id)
    const { data: saved, error: saveError } = await db.from('offers').update({ stripe_session_id: session.id }).eq('id', id).eq('stripe_attempt_id', o.stripe_attempt_id).eq('status', 'accepted').select('id').maybeSingle()
    if (saveError) throw saveError
    if (!saved || !session.url) return Response.json({ url: success })
    return Response.json({ url: session.url })
  } catch (error) {
    // Avoid logging credentials, request bodies or customer data.
    const message = error instanceof Error ? error.message : ''
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
    console.error('Offer checkout failed', { stripeStatus: /^Stripe request failed: [0-9]{3}$/.test(message) ? message : undefined, code: /^[A-Za-z0-9_]{1,32}$/.test(code) ? code : undefined, kind: error instanceof Error ? error.name : typeof error })
    return Response.json({ error: 'Не удалось открыть оплату. Попробуйте ещё раз.' }, { status: 502 })
  }
}
