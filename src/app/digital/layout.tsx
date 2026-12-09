import type { Metadata } from 'next'

const TITLE = 'AZUKITA Digital — конкурсы, игры, караоке, квизы и сценарии'
const DESCRIPTION =
  'Программы для ведущих и праздников: караоке-система, квиз-система, медиапульт для Windows и готовые музыкальные интерактивы. Оплата картой, мгновенное скачивание, цены с IVA.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/digital' },
  openGraph: {
    title: `${TITLE} | AZUKITA PRO`,
    description: DESCRIPTION,
    url: '/digital',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
  twitter: { card: 'summary_large_image', title: `${TITLE} | AZUKITA PRO`, description: DESCRIPTION },
}

export default function ProKonkursLayout({ children }: { children: React.ReactNode }) {
  return children
}
