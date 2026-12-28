'use client'

// Меню кабинета: слева на компьютере, полоской разделов сверху на телефоне.
// Текущий раздел подсвечен янтарным. У раздела с подразделами (CRM, Продвижение, PRO-клуб)
// подразделы показываются, когда раздел открыт.
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { Suspense, useEffect, useRef, useState } from 'react'
import Icon from '@/components/ui/Icon'
import { PLANNER_LINK, mainLinks, cabinetLinks, isCabinetLinkActive, type CabinetLink } from './links'

// Рамка кабинета: меню слева (телефон — сверху) и содержимое страницы справа.
export default function CabinetShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 w-full max-w-7xl mx-auto flex flex-col lg:flex-row">
      <Suspense fallback={<div className="hidden lg:block w-60 shrink-0" />}>
        <CabinetNav />
      </Suspense>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

// Дополнительные страницы, открываемые из кабинета, не должны терять его навигацию.
export function ExternalCabinetShell({ children }: { children: React.ReactNode }) {
  const { user } = useCurrentUser()
  return user?.role === 'specialist' ? <CabinetShell>{children}</CabinetShell> : <>{children}</>
}

function CabinetNav() {
  const pathname = usePathname() || '/'
  const tab = useSearchParams().get('tab')
  const [expanded, setExpanded] = useState(false)
  const { loading, user } = useCurrentUser()
  const stripRef = useRef<HTMLDivElement>(null)

  const links = cabinetLinks(user)
  const selfActive = (l: CabinetLink) =>
    isCabinetLinkActive(pathname, tab, l) ||
    // заказ относится к «Мои товары» / «Мои курсы»
    (l.href === '/digital/my' && pathname.startsWith('/digital/order')) ||
    (l.href === '/courses/my' && pathname.startsWith('/courses/order'))
  const groupActive = (l: CabinetLink) =>
    selfActive(l) || Boolean(l.children?.some((c) => isCabinetLinkActive(pathname, tab, c)))
  const current = links.find(groupActive)
  const primary = [
    ...links.filter(l => ['/dashboard', '/dashboard?tab=requests', '/dashboard?tab=clients', '/tenders?view=feed', '/dashboard?tab=profile'].includes(l.href)),
    { href: '/dashboard?tab=packages', label: 'Пакеты услуг', short: 'Пакеты', tab: 'packages', icon: 'box' },
    ...links.filter(l => ['/dashboard/top', '/dashboard/pro'].includes(l.href)),
  ]
  const secondary = links.filter(l => !primary.some(p => p.href === l.href))
  const secondaryActive = secondary.some(groupActive)
  useEffect(() => { setExpanded(false) }, [pathname, tab])

  // На телефоне прокручиваем полоску так, чтобы открытый раздел был виден
  useEffect(() => {
    const el = stripRef.current?.querySelector('[aria-current="page"]') as HTMLElement | null
    el?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [pathname, tab])

  if (!loading && !user) return null

  return (
    <>
      {/* Слева: компьютер */}
      <aside data-cabinet className="hidden lg:block w-60 shrink-0 pt-7">
        <nav aria-label="Кабинет" className="sticky top-[86px] max-h-[calc(100dvh-100px)] overflow-y-auto no-scrollbar space-y-1">
          <div className="px-4 pb-3 text-[10px] uppercase tracking-[0.2em] text-zinc-500">Мой кабинет</div>
          {links.map((l) => {
            const active = groupActive(l)
            return (
              <div key={l.href + l.label}>
                {l.group && <div className="px-4 pt-5 pb-2 text-[10px] uppercase tracking-widest text-zinc-500">{l.group}</div>}
                {l.divider && <div className="mx-4 my-3 border-t border-zinc-800" />}
                <Link
                  href={l.href}
                  aria-current={selfActive(l) ? 'page' : undefined}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition ${
                    active
                      ? 'az-on'
                      : 'text-zinc-300 hover:bg-zinc-900 hover:text-amber-100'
                  }`}
                >
                  <Icon name={l.icon || 'task'} />
                  {l.label}
                </Link>
                {active && l.children && l.children.length > 1 && (
                  <div className="ml-9 mt-1 mb-2 border-l border-zinc-800 space-y-0.5">
                    {l.children.map((c) => {
                      const on = isCabinetLinkActive(pathname, tab, c)
                      return (
                        <Link
                          key={c.href}
                          href={c.href}
                          aria-current={on ? 'page' : undefined}
                          className={`block pl-4 pr-3 py-1.5 -ml-px border-l text-[13px] transition ${
                            on ? 'border-amber-400 text-amber-200' : 'border-transparent text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {c.label}
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
          {/* На компьютере в кабинете нет общего меню слева, поэтому разделы сайта здесь */}
          <div className="px-4 pt-6 pb-2 text-xs text-zinc-500">Разделы сайта</div>
          {[...mainLinks(user), PLANNER_LINK]
            .filter((m) => !links.some((l) => l.href === m.href))
            .map((m) => (
              <Link key={m.href} href={m.href} className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-zinc-300 hover:bg-zinc-900 transition">
                <Icon name={m.icon || 'task'} />
                {m.label}
              </Link>
            ))}
        </nav>
      </aside>

      {/* Сверху: телефон. Разделов больше, чем помещается: полоска прокручивается вбок */}
      <nav
        aria-label="Кабинет"
        className="lg:hidden sticky top-[calc(58px+env(safe-area-inset-top))] z-30 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-zinc-800"
      >
        {user?.role === 'specialist' ? (
          <div className="px-3 py-2 space-y-2">
            <div className="grid grid-cols-3 min-[400px]:grid-cols-5 sm:grid-cols-9 gap-1.5">
              {primary.map(l => {
                const active = l.tab === 'profile' ? selfActive(l) : groupActive(l)
                const icon = l.tab === 'overview' ? 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z' : l.tab === 'requests' ? 'M21 11a8 8 0 0 1-8 8H5l-3 3v-9a9 9 0 0 1 19-2z M7 10h10 M7 14h7' : l.href === '/dashboard?tab=clients' ? 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-4 M16 3a4 4 0 0 1 0 8' : l.tab === 'profile' ? 'M20 21v-2a7 7 0 0 0-7-7h-2a7 7 0 0 0-7 7v2 M12 8a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7' : l.tab === 'packages' ? 'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10' : l.href === '/dashboard/top' ? 'M3 10v4h4l12 5V5L7 10z M7 14l2 6h3' : l.href === '/dashboard/pro' ? 'M3 9l4-5h10l4 5-9 12z M3 9h18 M7 4l5 17 5-17' : 'M13 2 3 14h8l-1 8 11-12h-8z'
                return <Link key={l.href} href={l.href} aria-current={active ? 'page' : undefined} className={`min-w-0 flex flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[11px] font-medium transition ${active ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-amber-500/50'}`}>
                  <svg aria-hidden="true" className="w-5 h-5 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={icon}/></svg>
                  <span>{l.href === '/dashboard?tab=clients' ? 'CRM' : l.short}</span>
                </Link>
              })}
              <button type="button" aria-expanded={expanded} aria-controls="cabinet-extra" onClick={() => setExpanded(v => !v)} className={`min-w-0 flex flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[11px] font-medium ${expanded || secondaryActive ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-zinc-800 bg-zinc-900 text-zinc-200'}`}>
                <svg aria-hidden="true" className="w-5 h-5 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 6h16 M4 12h16 M4 18h16"/></svg>
                Все разделы
              </button>
            </div>
            {expanded && <div id="cabinet-extra" className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-800 p-2 max-h-[45vh] overflow-y-auto">
              {secondary.map(l => <Link key={l.href} href={l.href} aria-current={groupActive(l) ? 'page' : undefined} className={`rounded-lg px-3 py-3 text-sm ${groupActive(l) ? 'bg-amber-500/15 text-amber-300' : 'bg-zinc-900 text-zinc-200'}`}>{l.label}</Link>)}
              {user.is_admin && <Link href="/admin" className="rounded-lg bg-zinc-900 px-3 py-3 text-sm text-zinc-200">Админка</Link>}
              <Link href="/rules?tab=specialists" className="rounded-lg bg-zinc-900 px-3 py-3 text-sm text-zinc-200">Правила и помощь</Link>
            </div>}
          </div>
        ) : <div ref={stripRef} className="flex gap-1.5 overflow-x-auto no-scrollbar px-3 py-2">
          {links.map((l) => {
            const active = groupActive(l)
            return (
              <Link
                key={l.href + l.label}
                href={l.href}
                aria-current={active ? 'page' : undefined}
                className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] whitespace-nowrap transition ${
                  active
                    ? 'bg-amber-500 text-zinc-950 font-medium'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-300'
                } ${l.divider ? 'ml-3' : ''}`}
              >
                <Icon name={l.icon || 'task'} className="w-5 h-5" />
                {l.short}
              </Link>
            )
          })}
        </div>}
        {current?.children && current.children.length > 1 && (
          <div className="flex gap-4 overflow-x-auto no-scrollbar px-4 pb-2 text-[13px]">
            {current.children.map((c) => {
              const on = isCabinetLinkActive(pathname, tab, c)
              return (
                <Link
                  key={c.href}
                  href={c.href}
                  className={`shrink-0 py-1 border-b-2 whitespace-nowrap ${
                    on ? 'border-amber-400 text-amber-200' : 'border-transparent text-zinc-400'
                  }`}
                >
                  {c.label}
                </Link>
              )
            })}
          </div>
        )}
      </nav>
    </>
  )
}
