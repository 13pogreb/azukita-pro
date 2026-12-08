'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

const TABS = [
  { id: 'clients', label: 'Для клиентов', href: '/rules' },
  { id: 'specialists', label: 'Для специалистов', href: '/rules?tab=specialists' },
] as const

// Вкладки страницы правил: «Для клиентов» открыта по умолчанию, ?tab=specialists открывает вторую.
export default function RulesTabs({ clients, specialists }: { clients: React.ReactNode; specialists: React.ReactNode }) {
  const active = useSearchParams().get('tab') === 'specialists' ? 'specialists' : 'clients'
  return (
    <>
      <nav className="grid grid-cols-2 gap-2 rounded-full bg-zinc-950 border border-zinc-800 p-1 max-w-md" aria-label="Для кого правила">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            scroll={false}
            aria-current={active === t.id ? 'page' : undefined}
            className={`text-center px-4 py-2.5 rounded-full text-xs uppercase tracking-wider transition ${
              active === t.id ? 'bg-amber-500 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-amber-100'
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className={active === 'clients' ? 'space-y-10' : 'hidden'}>{clients}</div>
      <div className={active === 'specialists' ? 'space-y-10' : 'hidden'}>{specialists}</div>
    </>
  )
}
