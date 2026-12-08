import { ExternalCabinetShell } from '@/components/nav/CabinetShell'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Бесплатный планер праздника: свадьба, день рождения, юбилей',
  description:
    'Бесплатный планер праздника от AZUKITA PRO: план подготовки по этапам, бюджет по статьям и команда специалистов в одном месте. Свадьба, день рождения, юбилей, крестины и другие праздники в Испании.',
  alternates: { canonical: '/planner' },
  openGraph: {
    title: 'Планер праздника | AZUKITA PRO',
    description: 'План, бюджет и команда для вашего праздника. Бесплатно.',
    url: '/planner',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
}

export default function PlannerLayout({ children }: { children: React.ReactNode }) {
  return <ExternalCabinetShell>{children}</ExternalCabinetShell>
}
