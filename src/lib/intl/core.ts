// Испанская и английская версии страниц для клиентов: адреса, связь версий (hreflang) и переключатель языка.
// Кабинеты, планер, афиша и остальные разделы пока только на русском.
import { ALL_CATEGORY_SEO } from '@/lib/categories'
import { INTL_CATEGORIES } from './categories'

export type IntlLang = 'es' | 'en'
export type SiteLang = 'ru' | IntlLang
export const INTL_LANGS: IntlLang[] = ['es', 'en']

export const HOME_PATH: Record<SiteLang, string> = { ru: '/', es: '/es', en: '/en' }
export const AGENCY_PATHS: Record<SiteLang, string> = {
  ru: '/organizatsiya-prazdnikov',
  es: '/es/organizacion-eventos',
  en: '/en/event-planning',
}
export const WEDDING_PATHS: Record<SiteLang, string> = { ru: '/wedding', es: '/wedding/es', en: '/wedding/en' }
export type LegalKey = 'contacts' | 'terms' | 'delivery' | 'refund' | 'privacy'
export const LEGAL_PATHS: Record<LegalKey, Record<SiteLang, string>> = {
  contacts: { ru: '/info/contacts', es: '/es/legal/aviso-legal', en: '/en/legal/legal-notice' },
  terms: { ru: '/info/terms', es: '/es/legal/condiciones-de-venta', en: '/en/legal/terms-of-sale' },
  delivery: { ru: '/info/delivery', es: '/es/legal/pago-y-entrega', en: '/en/legal/payment-and-delivery' },
  refund: { ru: '/info/refund', es: '/es/legal/devoluciones', en: '/en/legal/refunds' },
  privacy: { ru: '/info/privacy', es: '/es/legal/privacidad', en: '/en/legal/privacy' },
}
export const LEGAL_KEYS = Object.keys(LEGAL_PATHS) as LegalKey[]
export const legalKeyBySlug = (lang: IntlLang, slug: string) => LEGAL_KEYS.find((k) => LEGAL_PATHS[k][lang].endsWith(`/${slug}`))
const CATEGORY_BASE: Record<IntlLang, string> = { es: '/es/profesionales', en: '/en/professionals' }
const PROFILE_BASE: Record<SiteLang, string> = { ru: '/specialist', es: '/es/profesional', en: '/en/professional' }

export type LangPaths = Record<SiteLang, string>

export const profilePaths = (id: string): LangPaths => ({
  ru: `${PROFILE_BASE.ru}/${id}`,
  es: `${PROFILE_BASE.es}/${id}`,
  en: `${PROFILE_BASE.en}/${id}`,
})

/** value — значение категории в базе */
export function categoryPaths(value: string): LangPaths | null {
  const ru = ALL_CATEGORY_SEO.find((c) => c.value === value)
  const names = INTL_CATEGORIES[value]
  if (!ru || !names) return null
  return {
    ru: `/specialists/${ru.slug}`,
    es: `${CATEGORY_BASE.es}/${names.es.slug}`,
    en: `${CATEGORY_BASE.en}/${names.en.slug}`,
  }
}

/** Связка языковых версий для поисковиков. x-default — английская, для всех остальных иностранцев. */
export const hreflang = (p: LangPaths) => ({ ru: p.ru, es: p.es, en: p.en, 'x-default': p.en })

/** Язык страницы по её адресу */
export function langOfPath(pathname: string): SiteLang {
  const m = pathname.match(/^\/(?:wedding\/)?(es|en)(?:\/|$)/)
  return m ? (m[1] as IntlLang) : 'ru'
}

/** Та же страница на других языках. Если перевода нет, ведём на главную нужного языка. */
export function samePageInLangs(pathname: string): LangPaths {
  const path = pathname.replace(/\/$/, '') || '/'
  const all: LangPaths[] = [HOME_PATH, AGENCY_PATHS, WEDDING_PATHS, ...Object.values(LEGAL_PATHS)]
  const fixed = all.find((p) => Object.values(p).includes(path))
  if (fixed) return fixed
  const profile = path.match(/^\/(?:specialist|es\/profesional|en\/professional)\/([^/]+)$/)
  if (profile) return profilePaths(profile[1])
  for (const value of Object.keys(INTL_CATEGORIES)) {
    const p = categoryPaths(value)
    if (p && Object.values(p).includes(path)) return p
  }
  return { ...HOME_PATH, [langOfPath(path)]: path }
}

// Выполняется до загрузки React, чтобы программы чтения с экрана и браузер сразу знали язык страницы
export const HTML_LANG_SCRIPT = `(function(){var m=location.pathname.match(/^\\/(?:wedding\\/)?(es|en)(?:\\/|$)/);if(m)document.documentElement.lang=m[1]})()`
