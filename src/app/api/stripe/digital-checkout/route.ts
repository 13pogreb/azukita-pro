import { randomUUID } from 'node:crypto'
import { adminDb, userDb } from '@/lib/server/telegram'
import { stripeSession } from '@/lib/server/stripe'
import { digitalCheckoutReady, digitalOrigin, DIGITAL_PURPOSE } from '@/lib/server/digital'
import { MIN_PRICE_EUR, VAT_RATE, digitalPrice } from '@/lib/digitalShop'
import { truncate } from '@/lib/site'

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const headers = { 'Cache-Control': 'private, no-store' }
const json = (data: unknown, status = 200) => Response.json(data, { status, headers })

// Покупка цифрового товара AZUKITA Digital: создаёт страницу оплаты Stripe Checkout.
// Вход в аккаунт не обязателен (Google требует, чтобы купить можно было и без регистрации).
export async function POST(request: Request) {
  if (!digitalCheckoutReady()) return json({ error: 'Оплата картой скоро заработает.' }, 503)
  const body = await request.json().catch(() => null)
  const id = body?.productId
  if (typeof id !== 'string' || !uuid.test(id)) return json({ error: 'Некорректный товар.' }, 400)
  if (body?.consent !== true) return json({ error: 'Подтвердите согласие на мгновенный доступ к цифровому товару.' }, 400)

  try {
    const db = adminDb()
    const { data: product, error } = await db
      .from('pk_products')
      .select('id, seller_id, kind, title, short_description, price, currency, preview_image_url, is_active')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    if (!product || !product.is_active || product.kind === 'course')
      return json({ error: 'Товар не найден или снят с продажи.' }, 404)

    // Продаём только товары администратора: за них отвечает продавец, указанный в реквизитах сайта.
    const [{ data: seller }, { data: material }] = await Promise.all([
      db.from('profiles').select('is_admin').eq('id', product.seller_id).maybeSingle(),
      db.from('pk_product_materials').select('product_id').eq('product_id', id).maybeSingle(),
    ])
    if (!seller?.is_admin) return json({ error: 'Этот товар нельзя оплатить картой.' }, 409)
    if (!material) return json({ error: 'Файл товара ещё не загружен. Напишите нам.' }, 409)

    // В базе итоговая цена с IVA; отдельно считаем базу и налог для описания платежа
    const amount = digitalPrice(product.price)
    const cents = amount.totalCents
    if ((product.currency || 'EUR') !== 'EUR' || !Number.isSafeInteger(cents) || cents < MIN_PRICE_EUR * 100 || cents > 99999999)
      return json({ error: 'У товара не указана цена.' }, 409)

    const userClient = await userDb()
    const { data: { user } } = await userClient.auth.getUser()

    const site = digitalOrigin()
    const params = new URLSearchParams({
      mode: 'payment',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'eur',
      'line_items[0][price_data][unit_amount]': String(cents),
      'line_items[0][price_data][product_data][name]': truncate(product.title, 250),
      'metadata[purpose]': DIGITAL_PURPOSE,
      'metadata[product_id]': id,
      'metadata[amount_cents]': String(cents),
      'metadata[base_cents]': String(amount.netCents),
      'metadata[vat_cents]': String(amount.vatCents),
      'metadata[vat_rate]': String(VAT_RATE),
      'payment_intent_data[description]': 'AZUKITA Digital: ' + truncate(product.title, 150) + ' | Base imponible EUR ' + (amount.netCents / 100).toFixed(2) + ' | IVA ' + VAT_RATE + '% EUR ' + (amount.vatCents / 100).toFixed(2),
      'custom_text[submit][message]':
        'Цифровой товар. Ссылка на скачивание откроется сразу после оплаты. Цена включает IVA ' + VAT_RATE + '%.',
      locale: 'auto',
      // Только евро: валюта на странице товара, в Google и на оплате должна совпадать
      'adaptive_pricing[enabled]': 'false',
      // Только карта: Stripe сам добавляет к ней Apple Pay и Google Pay. Link и другие способы не показываем
      'allowed_payment_method_types[0]': 'card',
      success_url: site + '/digital/success?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: site + '/digital/' + id + '?cancelled=1',
    })
    if (product.short_description) params.set('line_items[0][price_data][product_data][description]', truncate(product.short_description, 300))
    if (product.preview_image_url?.startsWith('https://')) params.set('line_items[0][price_data][product_data][images][0]', product.preview_image_url)
    if (user) {
      params.set('client_reference_id', user.id)
      params.set('metadata[user_id]', user.id)
      if (user.email) params.set('customer_email', user.email)
    }
    const session = await stripeSession('', params, 'azukita-digital-' + randomUUID())
    if (!session.url) throw new Error('Missing checkout url')
    return json({ url: session.url })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    console.error('Digital checkout failed', {
      stripeStatus: /^Stripe request failed: [0-9]{3}$/.test(message) ? message : undefined,
      kind: error instanceof Error ? error.name : typeof error,
    })
    return json({ error: 'Не удалось открыть оплату. Попробуйте ещё раз.' }, 502)
  }
}
