import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'ПроКонкурс — сценарии и конкурсы для ведущих',
  description:
    'Готовые конкурсы, сценарии и игровые программы от ведущих Costa Blanca. Покупка и скачивание онлайн на AZUKITA PRO.',
  alternates: { canonical: '/prokonkurs' },
  openGraph: {
    title: 'ПроКонкурс | AZUKITA PRO',
    description: 'Готовые конкурсы, сценарии и игровые программы для ведущих.',
    url: '/prokonkurs',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
}

export default function ProKonkursLayout({ children }: { children: React.ReactNode }) {
  return children
}
