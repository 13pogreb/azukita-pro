'use client'

// Кнопка «Назад» под шапкой.
// На главной и на странице входа не показывается.
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import Icon from '@/components/ui/Icon'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { HOME_PATH, langOfPath } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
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

  const lang = langOfPath(pathname)
  if (lang !== 'ru') {
    if (!/^\/(es\/profesional|en\/professional)/.test(pathname)) return null
    return (
      <div className="az-back-row max-w-7xl mx-auto w-full px-4 md:px-8 pt-4 md:pt-5 flex items-center gap-3 min-w-0">
        <button type="button" onClick={() => (visited > 1 ? router.back() : router.push(HOME_PATH[lang]))} className="az-back">
          <Icon name="back" />
          {UI[lang].back}
        </button>
      </div>
    )
  }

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

  if (!showBack && !cabinetExternal) return null

  return (
    <div className="az-back-row max-w-7xl mx-auto w-full px-4 md:px-8 pt-4 md:pt-5 flex items-center gap-3 min-w-0">
      {cabinetExternal && <Link href="/dashboard" className="az-back"><Icon name="back" /> В кабинет</Link>}
      {showBack && (
        <button
          type="button"
          onClick={goBack}
          className="az-back"
        >
          <Icon name="back" />
          Назад
        </button>
      )}
    </div>
  )
}
