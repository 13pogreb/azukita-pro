import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Обучение — курсы для ивент-специалистов',
  description:
    'Онлайн и офлайн курсы для ведущих, диджеев, танцоров, кальянщиков, кейтеринга и других ивент-специалистов на AZUKITA PRO.',
  alternates: { canonical: '/courses' },
  openGraph: {
    title: 'Обучение | AZUKITA PRO',
    description: 'Онлайн и офлайн курсы от практиков ивент-индустрии.',
    url: '/courses',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
}

export default function CoursesLayout({ children }: { children: React.ReactNode }) {
  return children
}
