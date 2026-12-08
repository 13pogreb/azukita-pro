import { ExternalCabinetShell } from '@/components/nav/CabinetShell'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Быстрый тендер — специалисты на ваше событие',
  description:
    'Опишите событие и укажите бюджет — свободные ведущие, DJ, артисты и фотографы Costa Blanca пришлют свои предложения. Вы выбираете лучшее.',
  alternates: { canonical: '/tenders' },
  openGraph: {
    title: 'Быстрый тендер | AZUKITA PRO',
    description: 'Укажите бюджет — специалисты пришлют предложения, вы выберете лучшее.',
    url: '/tenders',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
}

export default function TendersLayout({ children }: { children: React.ReactNode }) {
  return <ExternalCabinetShell>{children}</ExternalCabinetShell>
}
