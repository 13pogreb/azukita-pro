import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import WeddingLanding from './WeddingLanding'
import './wedding.css'

// Свой шрифт для лендинга AZUKITA Wedding: чистый гротеск, как на оригинальном сайте
const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  weight: ['300', '400', '600', '700'],
  variable: '--font-wedding-sans',
  display: 'swap',
})

const TITLE = 'Свадебное агентство на Коста Бланке | AZUKITA Wedding — Организация свадеб в Испании'
const DESCRIPTION =
  'Организация свадеб в Испании под ключ: площадка, подрядчики, декор и программа. 7 лет в ивент-сфере и внимание к каждой паре. Стоимость организации 10% от бюджета.'

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: '/wedding' },
  openGraph: {
    type: 'website',
    title: TITLE,
    description: DESCRIPTION,
    url: '/wedding',
    images: [{ url: '/wedding-assets/img_0971.jpg' }],
  },
}

export default function WeddingPage() {
  return <WeddingLanding fontClass={inter.variable} />
}
