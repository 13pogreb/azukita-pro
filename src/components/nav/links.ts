// Единый список разделов сайта: из него строятся шапка, меню кабинета и хлебные крошки.
import type { CurrentUser } from '@/lib/useCurrentUser'
import { isPro } from '@/lib/membership'
import { AGENCY_PATHS, HOME_PATH, WEDDING_PATHS, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'

export type NavLink = { href: string; label: string; icon?: string; exact?: boolean }

// Название раздела /courses: курсы, которые специалисты продают друг другу
export const COURSES_LABEL = 'Академия AZUKITA'
export const COURSES_SUBTITLE = 'Курсы для ведущих, DJ, аниматоров и тех, кто хочет в ивент. Лучших берём в команду'

// Название раздела /digital (адрес и таблицы остаются прежними)
export const DIGITAL_LABEL = 'AZUKITA Digital'
export const DIGITAL_SUBTITLE = 'Конкурсы, игры, караоке, квизы и сценарии для вашего праздника'

// AZUKITA Digital открыт всем: клиенты тоже покупают цифровые товары.
// «Мои покупки» в кабинете показываем всем, кто вошёл.
export const canSeeProKonkurs = (u: CurrentUser | null) => Boolean(u)

// Главное меню в шапке
export function mainLinks(u: CurrentUser | null): NavLink[] {
  return [
    { href: '/organizatsiya-prazdnikov', label: 'Под ключ', icon: 'spark' },
    { href: '/#catalog', label: 'Каталог', icon: 'friends' },
    { href: '/tenders', label: 'Быстрый тендер', icon: 'bolt' },
    { href: '/events', label: 'Афиша', icon: 'ticket' },
    { href: '/digital', label: DIGITAL_LABEL, icon: 'dice' },
    { href: '/courses', label: COURSES_LABEL, icon: 'cap' },
  ]
}
// Меню испанской и английской версий: только переведённые разделы
export function intlLinks(lang: IntlLang): (NavLink & { short: string })[] {
  const t = UI[lang].nav
  return [
    { href: AGENCY_PATHS[lang], label: t.planning, short: t.planningShort, icon: 'spark' },
    { href: WEDDING_PATHS[lang], label: t.weddings, short: t.weddings, icon: 'heart' },
    { href: `${HOME_PATH[lang]}#catalog`, label: t.pros, short: t.prosShort, icon: 'friends' },
    { href: `${HOME_PATH[lang]}#enquiry`, label: t.quote, short: t.quoteShort, icon: 'send' },
  ]
}
export const PLANNER_LINK: NavLink = { href: '/planner', label: 'Планер', icon: 'cal' }

const isSpecialist = (u: CurrentUser | null) => u?.role === 'specialist'
// Закрытые разделы клуба видят участники PRO и администратор
const inClub = (u: CurrentUser | null) => Boolean(u?.is_admin) || (isSpecialist(u) && isPro(u?.membership))
const isMarketer = (u: CurrentUser | null) => u?.role === 'marketer'
// Раздел «Продвижение» (блогеры, таргетологи…) видят специалисты и рестораны, клиенты — нет
export const canSeePromotion = (u: CurrentUser | null) => u?.role === 'specialist' || u?.role === 'restaurant'
// Накопленные баллы (кэшбэк) — в кабинете клиента
const POINTS_LINK = { href: '/dashboard/points', label: 'Мои баллы', short: 'Баллы', icon: 'coin' }
const ROOMS_LINK = { href: '/rooms', label: 'Комнаты праздников', short: 'Комнаты', icon: 'list' }
const PROMOTION_LINK = { href: '/dashboard/promotion', label: 'Продвижение', short: 'Реклама', icon: 'megaphone' }

// Пункт меню кабинета. tab — вкладка внутри страницы /dashboard (?tab=…),
// children — подразделы, которые раскрываются, когда раздел открыт.
export type CabinetLink = NavLink & {
  short: string
  tab?: string
  children?: (NavLink & { tab?: string })[]
  // Отделить чертой от основных разделов
  divider?: boolean
  group?: string
}

// Вкладки кабинета специалиста на странице /dashboard
export const SPECIALIST_TABS = ['overview', 'requests', 'profile', 'packages', 'clients', 'settings'] as const
export type SpecialistTab = (typeof SPECIALIST_TABS)[number]

const extraLinks = (u: CurrentUser | null): CabinetLink[] => [
  {
    href: isSpecialist(u) ? '/tenders?view=feed' : '/tenders',
    label: isSpecialist(u) ? 'Лента тендеров' : 'Мои тендеры',
    short: 'Тендеры',
    icon: 'bolt',
    divider: isSpecialist(u),
  },
  { href: '/planner', label: 'Планер праздника', short: 'Планер', icon: 'cal' },
  // Общий кабинет праздника с клиентом / специалистами
  ...(isSpecialist(u) ? [] : [ROOMS_LINK]),
  ...(canSeeProKonkurs(u)
    ? [
        {
          href: '/digital/my',
          label: u?.is_admin ? 'Мои товары' : 'Мои покупки',
          short: u?.is_admin ? 'Товары' : 'Покупки',
          icon: 'dice',
        },
      ]
    : []),
  { href: '/courses/my', label: 'Мои курсы', short: 'Курсы', icon: 'cap' },
  { href: '/tickets/my', label: 'Мои билеты', short: 'Билеты', icon: 'ticket' },
]

// Разделы кабинета (боковое меню и полоска разделов сверху на телефоне)
export function cabinetLinks(u: CurrentUser | null): CabinetLink[] {
  // У рекламщика свой короткий кабинет: анкета, пакеты и заявки на одной странице
  if (isMarketer(u)) {
    return [
      { href: '/dashboard', label: 'Анкета и заявки', short: 'Кабинет', icon: 'user', exact: true },
      { href: '/courses/my', label: 'Мои курсы', short: 'Курсы', icon: 'cap' },
    ]
  }
  // Кабинет специалиста: каждый раздел про одно дело
  if (isSpecialist(u)) {
    return [
      { href: '/dashboard', label: 'Обзор', short: 'Обзор', icon: 'home', tab: 'overview', group: 'Моя работа' },
      { href: '/dashboard?tab=requests', label: 'Заявки и чаты', short: 'Заявки', icon: 'chat', tab: 'requests' },
      {
        href: '/dashboard?tab=clients',
        label: 'Клиенты и CRM',
        short: 'Клиенты',
        icon: 'friends',
        children: [
          { href: '/dashboard?tab=clients', label: 'Ссылка и баллы', tab: 'clients' },
          { href: ROOMS_LINK.href, label: 'Комнаты праздников' },
          { href: '/dashboard/crm', label: 'CRM: история заказов' },
        ],
      },
      { href: '/tenders?view=feed', label: 'Лента тендеров', short: 'Тендеры', icon: 'bolt' },
      { href: '/dashboard?tab=profile', label: 'Моя анкета', short: 'Анкета', icon: 'user', tab: 'profile', group: 'Развитие бизнеса', children: [{ href: '/dashboard?tab=profile', label: 'Анкета и портфолио', tab: 'profile' }, { href: '/dashboard?tab=packages', label: 'Пакеты услуг', tab: 'packages' }] },
      {
        href: '/dashboard/top',
        label: 'Продвижение',
        short: 'Реклама',
        icon: 'megaphone',
        children: [
          { href: '/dashboard/top', label: 'Топ в каталоге' },
          { href: PROMOTION_LINK.href, label: 'Блогеры и реклама' },
        ],
      },
      {
        href: '/dashboard/pro',
        label: 'PRO-клуб',
        short: 'PRO',
        icon: 'crown',
        children: [
          { href: '/dashboard/pro', label: inClub(u) ? 'Моя карта' : 'О клубе', exact: true },
          ...(inClub(u)
            ? [
                { href: '/dashboard/pro/projects', label: 'Закрытые проекты' },
                { href: '/dashboard/pro/members', label: 'Участники' },
              ]
            : []),
        ],
      },
      { href: '/dashboard?tab=settings', label: 'Настройки', short: 'Настройки', icon: 'gear', tab: 'settings', group: 'Аккаунт и инструменты' },
      // Баллы, которые специалист сам заработал как клиент у других специалистов
      { href: POINTS_LINK.href, label: 'Мои баллы (как клиент)', short: 'Мои баллы', icon: 'gift', divider: true },
      ...extraLinks(u).filter(l => !l.href.startsWith('/tenders')).map((l) => ({ ...l, divider: false })),
    ]
  }
  return [
    { href: '/dashboard', label: 'Профиль', short: 'Профиль', icon: 'user', exact: true },
    ...(u?.is_admin ? [{ href: '/dashboard/pro', label: 'PRO-клуб', short: 'PRO', icon: 'crown', exact: true }] : []),
    ...(inClub(u)
      ? [
          { href: '/dashboard/pro/projects', label: 'Закрытые проекты', short: 'Проекты', icon: 'lock' },
          { href: '/dashboard/pro/members', label: 'Участники клуба', short: 'Клуб', icon: 'friends' },
        ]
      : []),
    ...(canSeePromotion(u) ? [PROMOTION_LINK] : []),
    POINTS_LINK,
    ...extraLinks(u),
  ]
}

// Открыт ли пункт меню. tab — текущая вкладка ?tab= на странице /dashboard.
export function isCabinetLinkActive(pathname: string, tab: string | null, link: NavLink & { tab?: string }) {
  if (link.tab) return pathname === '/dashboard' && (tab || 'overview') === link.tab
  return isActive(pathname, link)
}

// Пункты выпадающего меню «Кабинет» в шапке (кроме «Выйти»)
export function accountLinks(u: CurrentUser | null): NavLink[] {
  if (isMarketer(u)) {
    return [
      { href: '/dashboard', label: 'Анкета и заявки', icon: 'user' },
      { href: '/courses/my', label: 'Мои курсы', icon: 'cap' },
      { href: '/rules?tab=specialists', label: 'Правила', icon: 'book' },
      ...(u?.is_admin ? [{ href: '/admin', label: 'Админка', icon: 'tool' }] : []),
    ]
  }
  if (isSpecialist(u)) {
    return [
      { href: '/dashboard', label: 'Обзор кабинета', icon: 'home' },
      { href: '/dashboard?tab=requests', label: 'Заявки и чаты', icon: 'chat' },
      { href: '/dashboard?tab=profile', label: 'Моя анкета и пакеты', icon: 'user' },
      { href: '/dashboard/crm', label: 'CRM: мои клиенты', icon: 'friends' },
      ROOMS_LINK,
      { href: '/dashboard?tab=settings', label: 'Настройки', icon: 'gear' },
      { href: '/rules?tab=specialists', label: 'Правила', icon: 'book' },
      ...(u?.is_admin ? [{ href: '/admin', label: 'Админка', icon: 'tool' }] : []),
    ]
  }
  return [
    { href: '/dashboard', label: 'Профиль', icon: 'user' },
    ...(isSpecialist(u) ? [{ href: '/dashboard/crm', label: 'CRM: мои клиенты', icon: 'list' }] : []),
    ...(isSpecialist(u) ? [{ href: '/dashboard/top', label: 'Топ', icon: 'task' }] : []),
    ...(isSpecialist(u) || u?.is_admin ? [{ href: '/dashboard/pro', label: 'PRO-клуб', icon: 'crown' }] : []),
    ...(canSeePromotion(u) ? [{ href: PROMOTION_LINK.href, label: 'Продвижение', icon: 'megaphone' }] : []),
    ...(isSpecialist(u) ? [] : [{ href: POINTS_LINK.href, label: POINTS_LINK.label, icon: POINTS_LINK.icon }]),
    ROOMS_LINK,
    ...(canSeeProKonkurs(u) ? [{ href: '/digital/my', label: u?.is_admin ? 'Мои товары' : 'Мои покупки', icon: 'dice' }] : []),
    { href: '/courses/my', label: 'Мои курсы', icon: 'cap' },
    { href: '/tickets/my', label: 'Мои билеты', icon: 'ticket' },
    { href: '/rules', label: 'Правила', icon: 'book' },
    ...(u?.is_admin ? [{ href: '/admin', label: 'Админка', icon: 'tool' }] : []),
  ]
}

export function isActive(pathname: string, link: NavLink) {
  if (link.href === '/tenders?view=feed') return pathname === '/tenders' || pathname.startsWith('/tenders/')
  if (link.href === '/#catalog') return pathname === '/' || pathname.startsWith('/specialist')
  if (/^\/(es|en)#/.test(link.href)) return link.href.endsWith('#catalog') && /^\/(es\/profesional|en\/professional)/.test(pathname)
  if (link.exact) return pathname === link.href
  // «Мои курсы» и «Мои товары» не подсвечивают общий раздел, и наоборот
  if (link.href === '/digital' || link.href === '/courses') {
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
  const myGoods = u?.is_admin ? 'Мои товары' : 'Мои покупки'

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
    case 'digital':
    case 'courses': {
      const isCourse = a === 'courses'
      const section: Crumb = { label: isCourse ? COURSES_LABEL : DIGITAL_LABEL, href: `/${a}` }
      const my: Crumb = { label: isCourse ? 'Мои курсы' : myGoods, href: `/${a}/my` }
      if (!b) return [home, { label: section.label }]
      if (b === 'my') return [home, cabinet, { label: my.label }]
      if (b === 'order' && c) return [home, cabinet, my, { label: 'Заказ' }]
      return [home, section, { label: isCourse ? 'Курс' : 'Товар' }]
    }
    case 'planner':
      return [home, { label: 'Планер праздника' }]
    case 'rooms':
      if (b === 'join') return [home, { label: 'Приглашение в комнату праздника' }]
      if (b === 'team') return [home, { label: 'Приглашение в команду праздника' }]
      if (b) return [home, cabinet, { label: 'Комнаты праздников', href: '/rooms' }, { label: 'Комната' }]
      return [home, cabinet, { label: 'Комнаты праздников' }]
    case 'events':
      if (b === 'new') return [home, { label: 'Афиша', href: '/events' }, { label: 'Добавить мероприятие' }]
      if (b) return [home, { label: 'Афиша', href: '/events' }, { label: 'Мероприятие' }]
      return [home, { label: 'Афиша' }]
    case 'rules':
      return [home, { label: 'Правила' }]
    case 'pro':
      return [home, { label: 'AZUKITA PRO' }]
    case 'specialist':
      return [home, { label: 'Каталог', href: '/#catalog' }, { label: 'Анкета специалиста' }]
    case 'specialists':
      return [home, { label: 'Каталог', href: '/#catalog' }, { label: b ? decodeURIComponent(b) : 'Категория' }]
    case 'admin': {
      const admin: Crumb = { label: 'Админка', href: '/admin' }
      if (b === 'crm') return [home, admin, { label: 'CRM заявок' }]
      if (b === 'club') return [home, admin, { label: 'Топ и PRO' }]
      if (b === 'referrals') return [home, admin, { label: 'Реферальные ссылки' }]
      if (b === 'prokonkurs') return [home, admin, { label: 'Digital и Академия' }]
      if (b === 'promotion') return [home, admin, { label: 'Продвижение: проверка анкет' }]
      if (b === 'events') return [home, admin, { label: 'Афиша / Импорт' }]
      return [home, { label: 'Админка' }]
    }
    default:
      return []
  }
}
