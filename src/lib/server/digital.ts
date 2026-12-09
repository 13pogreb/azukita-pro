import { adminDb } from '@/lib/server/telegram'
import { stripeSession, type StripeSession } from '@/lib/server/stripe'
import { SITE_URL } from '@/lib/site'

export const DIGITAL_PURPOSE = 'azukita_digital'

/** Оплата цифровых товаров включена и все ключи на месте. */
export function digitalCheckoutReady() {
  const key = process.env.STRIPE_SECRET_KEY || ''
  if (process.env.DIGITAL_SHOP_ENABLED !== 'true') return false
  if (!process.env.STRIPE_WEBHOOK_SECRET || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false
  if (process.env.VERCEL_ENV === 'production') return process.env.STRIPE_LIVE_ENABLED === 'true' && /^(sk|rk)_live_/.test(key)
  return /^(sk|rk)_test_/.test(key)
}

export function digitalOrigin() {
  return process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : SITE_URL
}

type DigitalSession = StripeSession & { customer_details?: { email?: string | null } | null }

export type DigitalDelivery = {
  productId: string
  title: string
  materialUrl: string
  email: string | null
}

/**
 * Проверяет оплаченную сессию Stripe и записывает покупку (повторный вызов безопасен).
 * Вызывается из webhook Stripe и со страницы «Спасибо», чтобы покупатель получил ссылку,
 * даже если webhook придёт на пару секунд позже.
 */
export async function fulfilDigitalSession(s: DigitalSession): Promise<DigitalDelivery | null> {
  const m = s.metadata || {}
  if (m.purpose !== DIGITAL_PURPOSE || s.payment_status !== 'paid' || s.mode !== 'payment' || s.currency !== 'eur') return null
  const productId = m.product_id
  const cents = Number(m.amount_cents)
  if (!productId || !Number.isSafeInteger(cents) || s.amount_total !== cents) return null

  const db = adminDb()
  const { data: product } = await db.from('pk_products').select('id, seller_id, title').eq('id', productId).maybeSingle()
  if (!product) return null
  const { data: material } = await db.from('pk_product_materials').select('material_url').eq('product_id', productId).maybeSingle()

  const userId = m.user_id && /^[a-f0-9-]{36}$/i.test(m.user_id) ? m.user_id : null
  const email = s.customer_details?.email || null
  const { data: inserted, error } = await db
    .from('digital_purchases')
    .upsert(
      {
        stripe_session_id: s.id,
        product_id: productId,
        product_title: product.title,
        amount_cents: cents,
        currency: 'EUR',
        customer_email: email,
        user_id: userId,
      },
      { onConflict: 'stripe_session_id', ignoreDuplicates: true }
    )
    .select('id')
  if (error) throw error

  // Первая запись: если покупатель вошёл в аккаунт, кладём покупку в «Мои покупки».
  // Оплаченный заказ сам открывает ему ссылку по правилам базы.
  if (inserted && inserted.length > 0 && userId && userId !== product.seller_id) {
    const { data: order } = await db
      .from('pk_orders')
      .insert({
        product_id: productId,
        buyer_id: userId,
        seller_id: product.seller_id,
        product_kind: 'konkurs',
        product_title: product.title,
        price: cents / 100,
        currency: 'EUR',
        status: 'paid',
        paid_at: new Date().toISOString(),
        payment_sent_at: new Date().toISOString(),
        commission_percent: 0,
        commission_paid: true,
        admin_note: 'Stripe ' + s.id,
      })
      .select('id')
      .maybeSingle()
    if (order) {
      await db.from('digital_purchases').update({ order_id: order.id }).eq('stripe_session_id', s.id)
      await db.from('pk_messages').insert({
        order_id: order.id,
        sender_id: null,
        is_system: true,
        body: '✅ Оплачено картой через Stripe. Ссылка на скачивание открыта на этой странице. Спасибо за покупку!',
      })
    }
  }

  return { productId, title: product.title, materialUrl: material?.material_url || '', email }
}

/** Сессия Stripe по id со страницы «Спасибо». */
export async function deliveryForSession(sessionId: string): Promise<DigitalDelivery | null> {
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) return null
  const s = (await stripeSession('/' + encodeURIComponent(sessionId))) as DigitalSession
  return fulfilDigitalSession(s)
}
