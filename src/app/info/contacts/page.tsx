import type { Metadata } from 'next'
import InfoPage from '@/components/InfoPage'
import { BUSINESS } from '@/lib/business'

export const metadata: Metadata = {
  title: 'Продавец и контакты',
  description: 'Реквизиты продавца цифровых товаров AZUKITA Digital и контакты для покупателей.',
  alternates: { canonical: '/info/contacts' },
}

function Row({ label, value, href }: { label: string; value: string; href?: string }) {
  if (!value) return null
  return (
    <div className="flex flex-col sm:flex-row sm:gap-4 py-2 border-b border-zinc-900">
      <dt className="sm:w-56 text-zinc-500">{label}</dt>
      <dd className="text-zinc-200">{href ? <a href={href} className="text-amber-300 hover:underline">{value}</a> : value}</dd>
    </div>
  )
}

export default function ContactsPage() {
  const tel = BUSINESS.phone.replace(/[^+0-9]/g, '')
  return (
    <InfoPage
      title="Продавец и контакты"
      updated="10.12.2026"
      intro="Здесь указан продавец цифровых товаров AZUKITA Digital, который принимает оплату, выдаёт чеки и отвечает за возвраты."
      sections={[
        {
          title: 'Реквизиты',
          body: (
            <dl>
              <Row label="Продавец" value={BUSINESS.legalName} />
              <Row label="Торговое название" value={BUSINESS.tradeName} />
              <Row label="NIF" value={BUSINESS.taxId} />
              <Row label="Адрес" value={BUSINESS.address} />
              <Row label="Email" value={BUSINESS.email} href={BUSINESS.email ? `mailto:${BUSINESS.email}` : undefined} />
              <Row label="Телефон и WhatsApp" value={BUSINESS.phone} href={tel ? `tel:${tel}` : undefined} />
            </dl>
          ),
        },
        {
          title: 'Как с нами связаться',
          body: (
            <p>
              Пишите на email или в WhatsApp. Отвечаем в течение {BUSINESS.replyHours} часов в рабочие дни. По вопросам заказа
              укажите название товара и email, с которого платили.
            </p>
          ),
        },
      ]}
    />
  )
}
