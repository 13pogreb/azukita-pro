'use client'

// Меню кабинета: слева на компьютере, панелью иконок внизу на телефоне.
// Текущий раздел подсвечен янтарным.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { Suspense } from 'react'
import { cabinetLinks, isActive } from './links'

// Рамка кабинета: меню слева (телефон — снизу) и содержимое страницы справа.
export default function CabinetShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 w-full max-w-7xl mx-auto flex">
      <Suspense fallback={<div className="hidden lg:block w-56 shrink-0" />}>
        <CabinetNav />
      </Suspense>
      <div className="flex-1 min-w-0 pb-24 lg:pb-0">{children}</div>
    </div>
  )
}

function CabinetNav() {
  const pathname = usePathname() || '/'
  const { loading, user } = useCurrentUser()
  if (!loading && !user) return null
  const links = cabinetLinks(user)
  const activeFor = (l: (typeof links)[number]) =>
    isActive(pathname, l) ||
    // заказ относится к «Мои товары» / «Мои курсы»
    (l.href === '/prokonkurs/my' && pathname.startsWith('/prokonkurs/order')) ||
    (l.href === '/courses/my' && pathname.startsWith('/courses/order'))

  return (
    <>
      {/* Слева: компьютер */}
      <aside className="hidden lg:block w-56 shrink-0 pl-8 pt-8">
        <nav aria-label="Кабинет" className="sticky top-24 space-y-1">
          <div className="px-4 pb-3 text-[10px] uppercase tracking-[0.2em] text-zinc-500">Мой кабинет</div>
          {links.map((l) => {
            const active = activeFor(l)
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition ${
                  active
                    ? 'bg-amber-500 text-zinc-950 font-medium'
                    : 'text-zinc-300 hover:bg-zinc-900 hover:text-amber-100'
                }`}
              >
                <span className="w-5 text-center">{l.icon}</span>
                {l.label}
              </Link>
            )
          })}
        </nav>
      </aside>

      {/* Внизу: телефон */}
      <nav
        aria-label="Кабинет"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-t border-zinc-800 pb-[env(safe-area-inset-bottom)]"
      >
        {/* Разделов может быть больше, чем помещается: панель прокручивается вбок */}
        <div className="flex overflow-x-auto no-scrollbar">
          {links.map((l) => {
            const active = activeFor(l)
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 min-w-[68px] shrink-0 flex flex-col items-center gap-0.5 pt-2 pb-2 text-[10px] transition ${
                  active ? 'text-amber-400' : 'text-zinc-400'
                }`}
              >
                <span className={`text-lg leading-none px-3 py-1 rounded-full ${active ? 'bg-amber-500/15' : ''}`}>{l.icon}</span>
                <span className="truncate max-w-full">{l.short}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
