'use client'

// Нижнее меню на телефоне: четыре главных раздела и «Меню» со всем остальным.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import Icon from '@/components/ui/Icon'
import { logout, useCurrentUser } from '@/lib/useCurrentUser'
import { langOfPath } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import { PLANNER_LINK, accountLinks, intlLinks, isActive, mainLinks, type NavLink } from './links'

const TABS: NavLink[] = [
  { href: '/#catalog', label: 'Каталог', icon: 'friends' },
  { href: '/tenders', label: 'Тендеры', icon: 'bolt' },
  { href: '/events', label: 'Афиша', icon: 'ticket' },
  { ...PLANNER_LINK },
]

export default function BottomNav() {
  const pathname = usePathname() || '/'
  const { loading, user } = useCurrentUser()
  const [open, setOpen] = useState(false)

  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const lang = langOfPath(pathname)
  if (lang !== 'ru') {
    // Все переведённые разделы помещаются в нижнюю строку, кнопка «Меню» не нужна
    if (pathname.startsWith('/wedding/')) return null
    return (
      <nav aria-label={UI[lang].nav.main} className="az-bottom">
        {intlLinks(lang).map((l) => {
          const on = isActive(pathname, l)
          return (
            <Link key={l.href} href={l.href} aria-current={on ? 'page' : undefined} className={on ? 'is-on' : ''}>
              <Icon name={l.icon!} />
              {l.short}
            </Link>
          )
        })}
      </nav>
    )
  }

  const rest = mainLinks(user).filter((l) => !TABS.some((t) => t.href === l.href))
  const account = user ? accountLinks(user) : [{ href: '/rules', label: 'Правила', icon: 'book' }]
  const row = (l: NavLink) => (
    <Link key={l.href + l.label} href={l.href} onClick={() => setOpen(false)} className="az-menu-row">
      <Icon name={l.icon || 'task'} />
      <span className="flex-1 min-w-0">{l.label}</span>
      <Icon name="next" className="az-menu-next" />
    </Link>
  )

  return (
    <>
      {open && (
        <div className="az-menu" role="dialog" aria-modal="true" aria-label="Меню">
          <p className="az-h1">Меню</p>
          <nav aria-label="Другие разделы" className="az-menu-card">{rest.map(row)}</nav>
          <nav aria-label="Личный кабинет" className="az-menu-card">
            {account.map(row)}
            {!loading && !user && row({ href: '/auth', label: 'Войти или зарегистрироваться', icon: 'user' })}
            {user && (
              <button type="button" onClick={logout} className="az-menu-row">
                <Icon name="exit" />
                <span className="flex-1 min-w-0">Выйти</span>
              </button>
            )}
          </nav>
        </div>
      )}
      <nav aria-label="Нижнее меню" className="az-bottom">
        {TABS.map((l) => {
          const on = !open && isActive(pathname, l)
          return (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} aria-current={on ? 'page' : undefined} className={on ? 'is-on' : ''}>
              <Icon name={l.icon!} />
              {l.label}
            </Link>
          )
        })}
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={open ? 'is-on' : ''}>
          <Icon name={open ? 'x' : 'menu'} />
          Меню
        </button>
      </nav>
    </>
  )
}
