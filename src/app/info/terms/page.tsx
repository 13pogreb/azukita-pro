import type { Metadata } from 'next'
import Link from 'next/link'
import InfoPage from '@/components/InfoPage'
import { BUSINESS } from '@/lib/business'
import { LEGAL_PATHS, hreflang } from '@/lib/intl/core'
import { VAT_RATE } from '@/lib/digitalShop'

export const metadata: Metadata = {
  title: 'Условия продажи цифровых товаров',
  description: 'Условия покупки и лицензия на использование цифровых товаров AZUKITA Digital.',
  alternates: { canonical: '/info/terms', languages: hreflang(LEGAL_PATHS.terms) },
}

export default function TermsPage() {
  const seller = [BUSINESS.legalName, BUSINESS.taxId ? 'NIF ' + BUSINESS.taxId : '', BUSINESS.address].filter(Boolean).join(', ')
  return (
    <InfoPage
      title="Условия продажи"
      updated="10.12.2026"
      sections={[
        {
          title: '1. Продавец',
          body: (
            <p>
              Цифровые товары раздела AZUKITA Digital продаёт {seller || 'продавец, указанный на странице'}{' '}
              (<Link href="/info/contacts" className="text-amber-300 underline">реквизиты и контакты</Link>). Другие специалисты
              сайта AZUKITA PRO эти товары не продают.
            </p>
          ),
        },
        {
          title: '2. Товар и лицензия',
          body: (
            <p>
              Вы покупаете цифровую копию товара и бессрочную лицензию на личное и профессиональное использование: можно
              проводить с ним свои мероприятия. Нельзя перепродавать, выкладывать в открытый доступ и передавать файлы третьим
              лицам. Состав товара и системные требования указаны на его странице.
            </p>
          ),
        },
        {
          title: '3. Цена и оплата',
          body: (
            <p>
              Цены указаны в евро, IVA {VAT_RATE}% включён. Оплата разовая, картой через Stripe. Подписок и скрытых платежей нет.
              Договор заключается в момент успешной оплаты.
            </p>
          ),
        },
        {
          title: '4. Доставка',
          body: (
            <p>
              Доставка электронная, мгновенная и бесплатная. Подробнее на странице{' '}
              <Link href="/info/delivery" className="text-amber-300 underline">«Доставка и оплата»</Link>.
            </p>
          ),
        },
        {
          title: '5. Право отказа и возврат',
          body: (
            <p>
              Порядок описан на странице <Link href="/info/refund" className="text-amber-300 underline">«Возврат»</Link>. Ваши
              законные права на товар надлежащего качества (гарантия соответствия) сохраняются.
            </p>
          ),
        },
        {
          title: '6. Споры',
          body: (
            <p>
              Сначала напишите нам, мы постараемся решить вопрос быстро. Применяется право Испании. Потребитель может также
              обратиться в службу защиты прав потребителей по месту жительства.
            </p>
          ),
        },
      ]}
    />
  )
}
