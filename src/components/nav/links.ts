// Единый список разделов сайта: из него строятся шапка, меню кабинета и хлебные крошки.
import type { CurrentUser } from '@/lib/useCurrentUser'
import { isPro } from '@/lib/membership'

export type NavLink = { href: string; label: string; icon?: string; exact?: boolean }

// Главное меню в шапке
export const MAIN_LINKS: NavLink[] = [
  { href: '/#catalog', label: 'Каталог', icon: '👥' },
  { href: '/tenders', label: 'Тендеры', icon: '⚡' },
  { href: '/prokonkurs', label: 'ProKonkurs', icon: '🎲' },
  { href: '/courses', label: 'Обучение', icon: '🎓' },
]
export const PLANNER_LINK: NavLink = { href: '/planner', label: 'Планер', icon: '🎉' }

const isSpecialist = (u: CurrentUser | null) => u?.role === 'specialist'
// Закрытые разделы клуба видят участники PRO и администратор
const inClub = (u: CurrentUser | null) => Boolean(u?.is_admin) || (isSpecialist(u) && isPro(u?.membership))
const isMarketer = (u: CurrentUser | null) => u?.role === 'marketer'
// Раздел «Продвижение» (блогеры, таргетологи…) видят специалисты и рестораны, клиенты — нет
export const canSeePromotion = (u: CurrentUser | null) => u?.role === 'specialist' || u?.role === 'restaurant'
// Накопленные баллы (кэшбэк) — в кабинете клиента
const POINTS_LINK = { href: '/dashboard/points', label: 'Мои баллы', short: 'Баллы', icon: '💎' }
const PROMOTION_LINK = { href: '/dashboard/promotion', label: 'Продвижение', short: 'Реклама', icon: '📣' }

// Разделы кабинета (боковое меню и нижняя панель на телефоне)
export function cabinetLinks(u: CurrentUser | null): (NavLink & { short: string })[] {
  // У рекламщика свой короткий кабинет: анкета, пакеты и заявки на одной странице
  if (isMarketer(u)) {
    return [
      { href: '/dashboard', label: 'Анкета и заявки', short: 'Кабинет', icon: '👤', exact: true },
      { href: '/courses/my', label: 'Мои курсы', short: 'Курсы', icon: '🎓' },
    ]
  }
  return [
    { href: '/dashboard', label: 'Профиль', short: 'Профиль', icon: '👤', exact: true },
    ...(isSpecialist(u) ? [{ href: '/dashboard/crm', label: 'CRM: клиенты', short: 'CRM', icon: '📋' }] : []),
    ...(isSpecialist(u) ? [{ href: '/dashboard/top', label: 'Топ', short: 'Топ', icon: '⭐' }] : []),
    ...(isSpecialist(u) || u?.is_admin ? [{ href: '/dashboard/pro', label: 'PRO-клуб', short: 'PRO', icon: '👑', exact: true }] : []),
    ...(inClub(u)
      ? [
          { href: '/dashboard/pro/projects', label: 'Закрытые проекты', short: 'Проекты', icon: '🔒' },
          { href: '/dashboard/pro/members', label: 'Участники клуба', short: 'Клуб', icon: '🤝' },
        ]
      : []),
    ...(canSeePromotion(u) ? [PROMOTION_LINK] : []),
    ...(isSpecialist(u) ? [] : [POINTS_LINK]),
    { href: '/tenders', label: isSpecialist(u) ? 'Лента тендеров' : 'Мои тендеры', short: 'Тендеры', icon: '⚡' },
    { href: '/planner', label: 'Планер праздника', short: 'Планер', icon: '🎉' },
    {
      href: '/prokonkurs/my',
      label: isSpecialist(u) ? 'Мои товары' : 'Мои покупки',
      short: isSpecialist(u) ? 'Товары' : 'Покупки',
      icon: '🎲',
    },
    { href: '/courses/my', label: 'Мои курсы', short: 'Курсы', icon: '🎓' },
  ]
}

// Пункты выпадающего меню «Кабинет» в шапке (кроме «Выйти»)
export function accountLinks(u: CurrentUser | null): NavLink[] {
  if (isMarketer(u)) {
    return [
      { href: '/dashboard', label: 'Анкета и заявки', icon: '👤' },
      { href: '/courses/my', label: 'Мои курсы', icon: '🎓' },
      { href: '/rules', label: 'Правила', icon: '📖' },
      ...(u?.is_admin ? [{ href: '/admin', label: 'Админка', icon: '🛠' }] : []),
    ]
  }
  return [
    { href: '/dashboard', label: 'Профиль', icon: '👤' },
    ...(isSpecialist(u) ? [{ href: '/dashboard/crm', label: 'CRM: мои клиенты', icon: '📋' }] : []),
    ...(isSpecialist(u) ? [{ href: '/dashboard/top', label: 'Топ', icon: '⭐' }] : []),
    ...(isSpecialist(u) || u?.is_admin ? [{ href: '/dashboard/pro', label: 'PRO-клуб', icon: '👑' }] : []),
    ...(canSeePromotion(u) ? [{ href: PROMOTION_LINK.href, label: 'Продвижение', icon: '📣' }] : []),
    ...(isSpecialist(u) ? [] : [{ href: POINTS_LINK.href, label: POINTS_LINK.label, icon: POINTS_LINK.icon }]),
    { href: '/prokonkurs/my', label: isSpecialist(u) ? 'Мои товары' : 'Мои покупки', icon: '🎲' },
    { href: '/courses/my', label: 'Мои курсы', icon: '🎓' },
    { href: '/rules', label: 'Правила', icon: '📖' },
    ...(u?.is_admin ? [{ href: '/admin', label: 'Админка', icon: '🛠' }] : []),
  ]
}

export function isActive(pathname: string, link: NavLink) {
  if (link.href === '/#catalog') return pathname === '/' || pathname.startsWith('/specialist')
  if (link.exact) return pathname === link.href
  // «Мои курсы» и «Мои товары» не подсвечивают общий раздел, и наоборот
  if (link.href === '/prokonkurs' || link.href === '/courses') {
    return pathname.startsWith(link.href) && !pathname.startsWith(link.href + '/my') && !pathname.startsWith(link.href + '/order')
  }
  return pathname === link.href || pathname.startsWith(link.href + '/')
}

export type Crumb = { label: string; href?: string }

// Хлебные крошки: «Главная › Кабинет › CRM». Пустой список — крошки не показываем.
export function getCrumbs(pathname: string, u: CurrentUser | null): Crumb[] {
  const home: Crumb = { label: 'Главная', href: '/' }
  const cabinet: Crumb = { label: 'Кабинет', href: '/dashboard' }
  const parts = pathname.split('/').filter(Boolean)
  const [a, b, c] = parts
  const myGoods = isSpecialist(u) ? 'Мои товары' : 'Мои покупки'

  switch (a) {
    case 'dashboard':
      if (b === 'crm') return [home, cabinet, { label: 'CRM' }]
      if (b === 'top') return [home, cabinet, { label: 'Топ' }]
      if (b === 'pro') {
        const club: Crumb = { label: 'PRO-клуб', href: '/dashboard/pro' }
        if (c === 'projects') return [home, cabinet, club, { label: 'Закрытые проекты' }]
        if (c === 'members') return [home, cabinet, club, { label: 'Участники клуба' }]
        return [home, cabinet, { label: 'PRO-клуб' }]
      }
      if (b === 'promotion') return [home, cabinet, { label: 'Продвижение' }]
      if (b === 'points') return [home, cabinet, { label: 'Мои баллы' }]
      if (b === 'agreement') return [home, cabinet, { label: 'Соглашение' }]
      return [home, { label: 'Кабинет' }]
    case 'tenders':
      if (b) return [home, { label: 'Тендеры', href: '/tenders' }, { label: 'Тендер' }]
      return [home, { label: 'Тендеры' }]
    case 'prokonkurs':
    case 'courses': {
      const isCourse = a === 'courses'
      const section: Crumb = { label: isCourse ? 'Обучение' : 'ProKonkurs', href: `/${a}` }
      const my: Crumb = { label: isCourse ? 'Мои курсы' : myGoods, href: `/${a}/my` }
      if (!b) return [home, { label: section.label }]
      if (b === 'my') return [home, cabinet, { label: my.label }]
      if (b === 'order' && c) return [home, cabinet, my, { label: 'Заказ' }]
      return [home, section, { label: isCourse ? 'Курс' : 'Товар' }]
    }
    case 'planner':
      return [home, { label: 'Планер праздника' }]
    case 'rules':
      return [home, { label: 'Правила' }]
    case 'pro':
      return [home, { label: 'AZUKITA PRO' }]
    case 'specialist':
      return [home, { label: 'Каталог', href: '/#catalog' }, { label: 'Анкета специалиста' }]
    case 'admin': {
      const admin: Crumb = { label: 'Админка', href: '/admin' }
      if (b === 'crm') return [home, admin, { label: 'CRM заявок' }]
      if (b === 'club') return [home, admin, { label: 'Топ и PRO' }]
      if (b === 'prokonkurs') return [home, admin, { label: 'ProKonkurs и Обучение' }]
      if (b === 'promotion') return [home, admin, { label: 'Продвижение: проверка анкет' }]
      return [home, { label: 'Админка' }]
    }
    default:
      return []
  }
}
