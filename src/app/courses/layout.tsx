import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Курсы для специалистов — обучение для ивент-индустрии',
  description:
    'Онлайн и офлайн курсы для ведущих, диджеев, танцоров, кальянщиков, кейтеринга и других ивент-специалистов на AZUKITA PRO.',
  alternates: { canonical: '/courses' },
  openGraph: {
    title: 'Курсы для специалистов | AZUKITA PRO',
    description: 'Онлайн и офлайн курсы от практиков ивент-индустрии.',
    url: '/courses',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
}

export default function CoursesLayout({ children }: { children: React.ReactNode }) {
  return children
}
