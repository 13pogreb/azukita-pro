import type { Metadata } from 'next'

const TITLE = 'Академия AZUKITA — курсы для ведущих, DJ и аниматоров'
const DESCRIPTION =
  'Курсы для ведущих, DJ, аниматоров и тех, кто хочет в ивент: онлайн по всему миру и офлайн в Испании. Лучших выпускников берём в команду AZUKITA.'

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
