import type { Metadata } from 'next'

const TITLE = 'Курсы для специалистов — обучение для ивент-индустрии'
const DESCRIPTION =
  'Онлайн и офлайн курсы для ведущих, диджеев, танцоров, кальянщиков, кейтеринга и организаторов в Испании и онлайн по всему миру на AZUKITA PRO.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/courses' },
  openGraph: {
    title: `${TITLE} | AZUKITA PRO`,
    description: DESCRIPTION,
    url: '/courses',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
  twitter: { card: 'summary_large_image', title: `${TITLE} | AZUKITA PRO`, description: DESCRIPTION },
}

export default function CoursesLayout({ children }: { children: React.ReactNode }) {
  return children
}
