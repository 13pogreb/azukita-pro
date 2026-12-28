'use client'

// Общая шапка сайта: логотип, тема, заявки и кабинет с выпадающим списком.
// Разделы сайта: слева на компьютере (SideNav), внизу на телефоне (BottomNav).
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useCurrentUser, logout } from '@/lib/useCurrentUser'
import { useNewRequests } from '@/lib/useNewRequests'
import Icon from '@/components/ui/Icon'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { accountLinks } from './links'

function Avatar({ url, name }: { url: string | null; name: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="az-ava" />
  }
  return (
    <span className="az-ava">
      {(name || '?').trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

export default function SiteHeader() {
  const pathname = usePathname() || '/'
  const { loading, user } = useCurrentUser()
  const [accountOpen, setAccountOpen] = useState(false)
  const accountRef = useRef<HTMLDivElement>(null)

  // Закрываем меню при переходе на другую страницу
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setAccountOpen(false)
  }

  // Клик мимо выпадающего списка или Esc закрывают его
  useEffect(() => {
    if (!accountOpen) return
    const onClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountOpen(false)
          }
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [accountOpen])

  const newRequests = useNewRequests(user)

  // У лендинга AZUKITA Wedding своя шапка в его собственном стиле
  if (pathname === '/wedding' || pathname.startsWith('/wedding/')) return null

  return (
    <header className="az-top">
      <div>
        <Link href="/" className="az-logo">
          AZUKITA <span>PRO</span>
        </Link>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          {user && (
            <Link
              href={user.role === 'specialist' ? '/dashboard?tab=requests' : '/dashboard'}
              className="az-ib"
              aria-label={newRequests > 0 ? `Заявки и чаты, ждут ответа: ${newRequests}` : 'Заявки и чаты'}
            >
              <Icon name="chat" />
              {newRequests > 0 && <span className="az-badge">{newRequests > 99 ? '99+' : newRequests}</span>}
            </Link>
          )}
          {/* Кабинет / Войти */}
          {loading ? (
            <span className="w-24 h-9" aria-hidden />
          ) : user ? (
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => {
                  setAccountOpen((v) => !v)
                              }}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                aria-label="Личный кабинет"
                className="az-ib"
              >
                <Avatar url={user.avatar_url} name={user.full_name} />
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
                      <Icon name={l.icon || 'task'} />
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
                    <Icon name="exit" />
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
        </div>
      </div>
    </header>
  )
}
