// Общие тексты и справочники для продажи цифровых товаров AZUKITA Digital через Stripe и Google Merchant Center.
// Один источник правды: эти же тексты стоят на странице товара, в правилах и в фиде Google.

/** Категории Google (google_product_category). Числа — из официальной таксономии Google. */
export const GOOGLE_CATEGORIES: { id: string; label: string }[] = [
  { id: '313', label: 'Программы для компьютера (Software > Computer Software)' },
  { id: '5032', label: 'Цифровые товары (Software > Digital Goods & Currency)' },
  { id: '2092', label: 'Программное обеспечение в целом (Software)' },
]
export const DEFAULT_GOOGLE_CATEGORY = '313'

export const DIGITAL_DELIVERY_SHORT =
  'Цифровой товар, доставка бесплатно. Ссылка на скачивание открывается сразу после оплаты.'

export const DIGITAL_DELIVERY_FULL =
  'Это цифровой товар: ничего физического не отправляется, доставка 0 €. Сразу после оплаты картой через Stripe открывается страница со ссылкой на скачивание. Если вы вошли в аккаунт, ссылка также сохраняется в разделе «Мои покупки». Если ссылка потерялась, напишите нам, и мы пришлём её на ваш email.'

export const DIGITAL_PRICE_NOTE = "Итоговая цена, IVA 21% уже включён. Других платежей нет."

export const DIGITAL_CONSENT_TEXT =
  'Я хочу получить доступ к цифровому товару сразу после оплаты и понимаю, что поэтому теряю право отказаться от покупки в течение 14 дней (art. 103 m) RDL 1/2007). Если товар не работает или не соответствует описанию, деньги вернут.'

/** Минимальная цена, которую принимает Stripe в EUR. */
export const MIN_PRICE_EUR = 0.5

/** Ставка IVA в Испании для цифровых товаров. */
export const VAT_RATE = 21

/**
 * В админке вводится итоговая цена для покупателя, уже с IVA (например, 5,90 €).
 * Отсюда считаем, сколько в ней налога и сколько остаётся продавцу.
 * Покупатель везде (страница, Stripe, Google) видит ровно введённую цену.
 */
export function digitalPrice(totalPrice: number | string) {
  const totalCents = Math.round(Number(totalPrice) * 100)
  const netCents = Math.round((totalCents * 100) / (100 + VAT_RATE))
  const vatCents = totalCents - netCents
  return { netCents, vatCents, totalCents, net: netCents / 100, vat: vatCents / 100, total: totalCents / 100 }
}
