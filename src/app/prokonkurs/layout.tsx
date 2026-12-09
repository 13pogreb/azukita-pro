import type { Metadata } from 'next'

const TITLE = 'AZUKITA Digital — конкурсы, игры, караоке, квизы и сценарии'
const DESCRIPTION =
  'Конкурсы, игры, караоке, квизы и сценарии для вашего праздника от ведущих Испании и со всего мира. Покупка и скачивание онлайн на AZUKITA PRO.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/prokonkurs' },
  openGraph: {
    title: `${TITLE} | AZUKITA PRO`,
    description: DESCRIPTION,
    url: '/prokonkurs',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
  twitter: { card: 'summary_large_image', title: `${TITLE} | AZUKITA PRO`, description: DESCRIPTION },
}

export default function ProKonkursLayout({ children }: { children: React.ReactNode }) {
  return children
}
