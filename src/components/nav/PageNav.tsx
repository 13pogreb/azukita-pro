'use client'

// Полоска под шапкой: «← Назад» и хлебные крошки «Главная › Кабинет › CRM».
// На главной и на странице входа не показывается.
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { getCrumbs } from './links'

// Сколько страниц человек открыл внутри сайта в этой вкладке.
// Если это первая страница (пришёл по ссылке), «Назад» ведёт на шаг выше, а не прочь с сайта.
let visited = 0

export default function PageNav() {
  const pathname = usePathname() || '/'
  const router = useRouter()
  const { user } = useCurrentUser()

  useEffect(() => {
    visited += 1
  }, [pathname])

  const crumbs = getCrumbs(pathname, user)
  if (crumbs.length < 2) return null

  // «Назад» показываем на внутренних страницах (глубже одного уровня)
  const parent = [...crumbs].reverse().find((c, i) => i > 0 && c.href)
  const cabinetExternal = user?.role === 'specialist' && ['/tenders', '/planner', '/rules'].some(p => pathname === p || pathname.startsWith(p + '/'))
  const showBack = !cabinetExternal && crumbs.length >= 3 && parent

  const goBack = () => {
    if (visited > 1) router.back()
    else if (parent?.href) router.push(parent.href)
  }

  return (
    <div className="max-w-7xl mx-auto w-full px-4 md:px-8 pt-4 md:pt-5 flex items-center gap-3 min-w-0">
      {cabinetExternal && <Link href="/dashboard" className="shrink-0 rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-xs text-amber-200 hover:border-amber-500/60">← В кабинет</Link>}
      {showBack && (
        <button
          type="button"
          onClick={goBack}
          className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full border border-zinc-800 bg-zinc-900/60 hover:border-amber-500/60 text-xs uppercase tracking-wider text-zinc-200 transition"
        >
          ← Назад
        </button>
      )}
      <nav aria-label="Вы здесь" className="min-w-0">
        <ol className="flex items-center gap-1.5 text-xs text-zinc-500 overflow-x-auto whitespace-nowrap no-scrollbar">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1
            return (
              <li key={i} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-zinc-700">›</span>}
                {last || !c.href ? (
                  <span className={last ? 'text-amber-200' : ''} aria-current={last ? 'page' : undefined}>
                    {c.label}
                  </span>
                ) : (
                  <Link href={c.href} className="hover:text-amber-300 transition py-1">
                    {c.label}
                  </Link>
                )}
              </li>
            )
          })}
        </ol>
      </nav>
    </div>
  )
}
