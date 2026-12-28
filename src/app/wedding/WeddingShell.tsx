import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import JsonLd from '@/components/JsonLd'
import { SITE_REGION_CITIES_ES } from '@/lib/region'
import { SITE_URL } from '@/lib/site'
import WeddingLanding from './WeddingLanding'
import { DICT, WEDDING_LANGS, type WeddingLang } from './i18n'
import './wedding.css'

// Свой шрифт для лендинга AZUKITA Wedding: чистый гротеск, как на оригинальном сайте
const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  weight: ['300', '400', '600', '700'],
  variable: '--font-wedding-sans',
  display: 'swap',
})

export function weddingMetadata(lang: WeddingLang): Metadata {
  const { title, description } = DICT[lang].meta
  const url = WEDDING_LANGS.find((l) => l.lang === lang)!.href
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: url,
      languages: { ru: '/wedding', es: '/wedding/es', en: '/wedding/en', uk: '/wedding/ua', 'x-default': '/wedding/en' },
    },
    openGraph: {
      type: 'website',
      locale: lang === 'en' ? 'en_US' : lang === 'es' ? 'es_ES' : lang === 'ua' ? 'uk_UA' : 'ru_RU',
      title,
      description,
      url,
      images: [{ url: '/wedding-assets/img_0971.jpg' }],
    },
  }
}

const IN_LANGUAGE: Record<WeddingLang, string> = { ru: 'ru', es: 'es', en: 'en', ua: 'uk' }

// Разметка Schema.org для свадебного лендинга: услуга агентства с городами Коста-Бланки и FAQ
function weddingSchema(lang: WeddingLang) {
  const t = DICT[lang]
  const url = `${SITE_URL}${WEDDING_LANGS.find((l) => l.lang === lang)!.href}`
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${url}#service`,
      name: t.meta.title,
      serviceType: 'Wedding planning',
      description: t.meta.description,
      url,
      inLanguage: IN_LANGUAGE[lang],
      image: `${SITE_URL}/wedding-assets/img_0971.jpg`,
      provider: { '@id': `${SITE_URL}/#organization` },
      areaServed: [
        { '@type': 'AdministrativeArea', name: 'Costa Blanca' },
        ...SITE_REGION_CITIES_ES.map((name) => ({ '@type': 'City', name })),
      ],
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: t.services.title,
        itemListElement: t.services.items.map((c) => ({
          '@type': 'Offer',
          itemOffered: { '@type': 'Service', name: c.title, description: c.text.join(' ') },
        })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      url,
      inLanguage: IN_LANGUAGE[lang],
      mainEntity: t.faq.items.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a.join(' ') },
      })),
    },
  ]
}

export function WeddingPageFor({ lang }: { lang: WeddingLang }) {
  return (
    <>
      <JsonLd data={weddingSchema(lang)} />
      <WeddingLanding fontClass={inter.variable} lang={lang} />
    </>
  )
}
