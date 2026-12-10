import type { Metadata } from 'next'
import CabinetShell from '@/components/nav/CabinetShell'

export const metadata: Metadata = { title: 'Мои билеты — AZUKITA Tickets', robots: { index: false, follow: false } }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <CabinetShell>{children}</CabinetShell>
}
