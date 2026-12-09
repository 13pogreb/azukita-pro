import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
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
      languages: { ru: '/wedding', en: '/wedding/en', uk: '/wedding/ua' },
    },
    openGraph: {
      type: 'website',
      locale: lang === 'en' ? 'en_US' : lang === 'ua' ? 'uk_UA' : 'ru_RU',
      title,
      description,
      url,
      images: [{ url: '/wedding-assets/img_0971.jpg' }],
    },
  }
}

export function WeddingPageFor({ lang }: { lang: WeddingLang }) {
  return <WeddingLanding fontClass={inter.variable} lang={lang} />
}
