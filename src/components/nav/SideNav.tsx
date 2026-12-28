'use client'

// Левое меню на компьютере. В кабинете вместо него показывается меню кабинета (см. CSS: [data-cabinet]).
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon from '@/components/ui/Icon'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { PLANNER_LINK, isActive, mainLinks } from './links'

export default function SideNav() {
  const pathname = usePathname() || '/'
  const { user } = useCurrentUser()
  return (
    <aside className="az-side">
      <nav aria-label="Главное меню">
        {[...mainLinks(user), PLANNER_LINK].map((l) => {
          const on = isActive(pathname, l)
          return (
            <Link key={l.href} href={l.href} aria-current={on ? 'page' : undefined} className={`az-side-link ${on ? 'is-on' : ''}`}>
              <Icon name={l.icon || 'task'} />
              {l.label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}
