import { ExternalCabinetShell } from '@/components/nav/CabinetShell'
import JsonLd from '@/components/JsonLd'
import type { Metadata } from 'next'
import { SITE_NAME, SITE_URL } from '@/lib/site'

const TITLE = 'Бесплатный планер праздника: свадьба, день рождения, юбилей'
const DESCRIPTION =
  'Бесплатный планер праздника от AZUKITA PRO: план подготовки по этапам, бюджет по статьям и команда специалистов в одном месте. Свадьба, день рождения, юбилей, крестины и другие праздники в Испании.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/planner' },
  openGraph: {
    title: 'Планер праздника | AZUKITA PRO',
    description: DESCRIPTION,
    url: '/planner',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
  twitter: { card: 'summary_large_image', title: 'Планер праздника | AZUKITA PRO', description: DESCRIPTION },
}

const PLANNER_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Планер праздника AZUKITA PRO',
  url: `${SITE_URL}/planner`,
  description: DESCRIPTION,
  applicationCategory: 'LifestyleApplication',
  operatingSystem: 'Web',
  inLanguage: 'ru',
  provider: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
  areaServed: { '@type': 'Country', name: 'Spain' },
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
}

export default function PlannerLayout({ children }: { children: React.ReactNode }) {
  return (
    <ExternalCabinetShell>
      <JsonLd data={PLANNER_SCHEMA} />
      {children}
    </ExternalCabinetShell>
  )
}
