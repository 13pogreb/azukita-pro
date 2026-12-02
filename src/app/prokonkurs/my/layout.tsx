import CabinetShell from '@/components/nav/CabinetShell'

// Меню кабинета вокруг страницы
export default function CabinetLayout({ children }: { children: React.ReactNode }) {
  return <CabinetShell>{children}</CabinetShell>
}
