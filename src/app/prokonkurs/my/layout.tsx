import type { Metadata } from 'next'
import CabinetShell from '@/components/nav/CabinetShell'

export const metadata: Metadata = {
  title: 'Мои покупки и товары — AZUKITA Digital',
  robots: { index: false, follow: false },
}

// Меню кабинета вокруг страницы
export default function CabinetLayout({ children }: { children: React.ReactNode }) {
  return <CabinetShell>{children}</CabinetShell>
}
