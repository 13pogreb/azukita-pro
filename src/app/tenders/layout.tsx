import { ExternalCabinetShell } from '@/components/nav/CabinetShell'
import JsonLd from '@/components/JsonLd'
import type { Metadata } from 'next'
import { SITE_NAME, SITE_URL } from '@/lib/site'

const TITLE = 'Быстрый тендер — специалисты на ваше событие в Испании'
const DESCRIPTION =
  'Опишите событие и укажите бюджет — свободные ведущие, DJ, артисты, декораторы и фотографы по всей Испании пришлют свои предложения. Вы выбираете лучшее.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/tenders' },
  openGraph: {
    title: 'Быстрый тендер | AZUKITA PRO',
    description: DESCRIPTION,
    url: '/tenders',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
  twitter: { card: 'summary_large_image', title: 'Быстрый тендер | AZUKITA PRO', description: DESCRIPTION },
}

const TENDER_SCHEMA = [
  {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Быстрый тендер на подбор ивент-специалистов в Испании',
    serviceType: 'Организация тендеров на мероприятия',
    url: `${SITE_URL}/tenders`,
    description: DESCRIPTION,
    provider: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
    areaServed: { '@type': 'Country', name: 'Spain' },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'Сколько стоит запуск быстрого тендера на AZUKITA PRO?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Запуск тендера и получение предложений от специалистов полностью бесплатны для заказчиков. Сервисный сбор оплачивается только при финальном бронировании выбранного специалиста.',
        },
      },
      {
        '@type': 'Question',
        name: 'Как работает слепой выбор в быстром тендере?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Вы видите предложенную цену и сообщение специалиста, но до выбора победителя не видите его имя. Это гарантирует честный подбор. Специалисты не могут предлагать ставку ниже 65% вашего бюджета.',
        },
      },
      {
        '@type': 'Question',
        name: 'Сколько открытых тендеров можно создать одновременно?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Одновременно можно держать до 5 открытых тендеров, например, отдельно на ведущего, фотографа, видеографа, диджея и декоратора по всей Испании.',
        },
      },
    ],
  },
]

export default function TendersLayout({ children }: { children: React.ReactNode }) {
  return (
    <ExternalCabinetShell>
      <JsonLd data={TENDER_SCHEMA} />
      {children}
    </ExternalCabinetShell>
  )
}
