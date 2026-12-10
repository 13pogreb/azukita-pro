import type { Metadata } from 'next'
import { ExternalCabinetShell } from '@/components/nav/CabinetShell'

export const metadata: Metadata = {
  title: 'Комната праздника',
  robots: { index: false, follow: false },
}

export default function RoomsLayout({ children }: { children: React.ReactNode }) {
  return <ExternalCabinetShell>{children}</ExternalCabinetShell>
}
