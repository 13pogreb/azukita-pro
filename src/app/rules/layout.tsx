import { ExternalCabinetShell } from '@/components/nav/CabinetShell'

export default function RulesLayout({ children }: { children: React.ReactNode }) {
  return <ExternalCabinetShell>{children}</ExternalCabinetShell>
}
