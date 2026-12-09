'use client'

// Общая шапка сайта: логотип, главное меню, кнопка «Кабинет» с выпадающим списком.
// На телефоне меню прячется под «☰».
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useCurrentUser, logout } from '@/lib/useCurrentUser'
import { PLANNER_LINK, accountLinks, isActive, mainLinks } from './links'

function Avatar({ url, name }: { url: string | null; name: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="w-7 h-7 rounded-full object-cover border border-amber-500/50" />
  }
  return (
    <span className="w-7 h-7 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-center">
      {(name || '?').trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

export default function SiteHeader() {
  const pathname = usePathname() || '/'
  const { loading, user } = useCurrentUser()
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const accountRef = useRef<HTMLDivElement>(null)

  // Закрываем меню при переходе на другую страницу
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setMenuOpen(false)
    setAccountOpen(false)
  }

  // Клик мимо выпадающего списка или Esc закрывают его
  useEffect(() => {
    if (!accountOpen && !menuOpen) return
    const onClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountOpen(false)
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [accountOpen, menuOpen])

  const linkCls = (active: boolean) =>
    `px-3 py-2 rounded-full text-xs uppercase tracking-wider transition ${
      active ? 'text-amber-300 bg-amber-500/10' : 'text-zinc-300 hover:text-amber-200'
    }`

  const plannerActive = isActive(pathname, PLANNER_LINK)

  // У лендинга AZUKITA Wedding своя шапка в его собственном стиле
  if (pathname === '/wedding' || pathname.startsWith('/wedding/')) return null

  return (
    <header className="sticky top-0 pt-[env(safe-area-inset-top)] z-40 bg-[#0a0a0a]/90 backdrop-blur-md border-b border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 md:px-8 h-14 md:h-16 flex items-center justify-between gap-3">
        <Link href="/" className="shrink-0 text-lg md:text-xl font-light tracking-wide text-amber-100 hover:text-amber-50 whitespace-nowrap">
          AZUKITA <span className="text-amber-400">PRO</span>
        </Link>

        {/* Главное меню: компьютер */}
        <nav aria-label="Главное меню" className="hidden lg:flex items-center gap-1">
          {mainLinks(user).map((l) => (
            <Link key={l.href} href={l.href} className={linkCls(isActive(pathname, l))} aria-current={isActive(pathname, l) ? 'page' : undefined}>
              {l.label}
            </Link>
          ))}
          <Link
            href={PLANNER_LINK.href}
            aria-current={plannerActive ? 'page' : undefined}
            className={`planner-glow ml-2 px-4 py-2 rounded-full text-xs uppercase tracking-wider text-white font-bold bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-400 hover:brightness-110 transition ${
              plannerActive ? 'ring-2 ring-amber-300' : ''
            }`}
          >
            🎉 Планер
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          {/* Кабинет / Войти */}
          {loading ? (
            <span className="w-24 h-9" aria-hidden />
          ) : user ? (
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => {
                  setAccountOpen((v) => !v)
                  setMenuOpen(false)
                }}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                className={`flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full border text-xs uppercase tracking-wider transition ${
                  accountOpen || pathname.startsWith('/dashboard')
                    ? 'border-amber-500 text-amber-200 bg-amber-500/10'
                    : 'border-zinc-700 text-zinc-200 hover:border-amber-500/60'
                }`}
              >
                <Avatar url={user.avatar_url} name={user.full_name} />
                <span className="hidden sm:inline">Кабинет</span>
                <span className="text-[10px] text-zinc-400">▾</span>
              </button>
              {accountOpen && (
                <div role="menu" className="absolute right-0 mt-2 w-60 rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/60 py-2 overflow-hidden">
                  {user.full_name && (
                    <div className="px-4 pt-1 pb-3 mb-1 border-b border-zinc-800">
                      <div className="text-sm text-amber-100 truncate">{user.full_name}</div>
                      <div className="text-[10px] uppercase tracking-widest text-zinc-500 mt-0.5">
                        {user.role === 'specialist' ? 'Специалист' : 'Клиент'}
                      </div>
                    </div>
                  )}
                  {accountLinks(user).map((l) => (
                    <Link
                      key={l.href}
                      href={l.href}
                      role="menuitem"
                      className={`flex items-center gap-3 px-4 py-2.5 text-sm transition ${
                        pathname === l.href ? 'text-amber-300 bg-amber-500/10' : 'text-zinc-300 hover:bg-zinc-900 hover:text-amber-100'
                      }`}
                    >
                      <span className="w-5 text-center">{l.icon}</span>
                      {l.label}
                    </Link>
                  ))}
                  <div className="my-1 border-t border-zinc-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={logout}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-400 hover:bg-red-500/10 transition"
                  >
                    <span className="w-5 text-center">⎋</span>
                    Выйти
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/auth"
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
            >
              Войти
            </Link>
          )}

          {/* ☰ для телефона */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen((v) => !v)
              setAccountOpen(false)
            }}
            aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
            aria-expanded={menuOpen}
            className="lg:hidden w-10 h-10 flex items-center justify-center rounded-full border border-zinc-700 text-zinc-200 text-lg"
          >
            {menuOpen ? '✕' : '☰'}
          </button>
        </div>
      </div>

      {/* Меню на телефоне */}
      {menuOpen && (
        <nav aria-label="Главное меню" className="lg:hidden border-t border-zinc-800 bg-[#0a0a0a] px-4 py-4 space-y-2">
          {mainLinks(user).map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl text-sm uppercase tracking-wider border transition ${
                isActive(pathname, l) ? 'border-amber-500 text-amber-200 bg-amber-500/10' : 'border-zinc-800 text-zinc-200'
              }`}
            >
              <span>{l.icon}</span>
              {l.label}
            </Link>
          ))}
          <Link
            href={PLANNER_LINK.href}
            className="relative flex items-center gap-3 px-4 py-3.5 rounded-2xl text-sm uppercase tracking-wider text-white font-bold bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-400"
          >
            <span>🎉</span>
            Планер праздника
            <span className="ml-auto px-2 py-0.5 rounded-full bg-emerald-400 text-zinc-950 text-[9px] font-bold tracking-wider">бесплатно</span>
          </Link>
          {!loading && !user && (
            <Link href="/auth" className="flex justify-center px-4 py-3.5 rounded-2xl bg-amber-500 text-zinc-950 font-bold text-sm uppercase tracking-wider">
              Войти или зарегистрироваться
            </Link>
          )}
        </nav>
      )}
    </header>
  )
}
