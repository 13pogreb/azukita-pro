import type { MetadataRoute } from 'next'
import { ALL_CATEGORY_SEO } from '@/lib/categories'
import { EVENT_CATEGORIES, EVENT_CITIES, eventPath, isSeoRegion } from '@/lib/events'
import { AGENCY_PATHS, HOME_PATH, INTL_LANGS, LEGAL_PATHS, WEDDING_PATHS, categoryPaths, hreflang, profilePaths, type LangPaths } from '@/lib/intl/core'
import { INTL_CITIES, cityPaths } from '@/lib/intl/cities'
import { getFilledCategories, getIntlCards } from '@/lib/server/intlData'
import { getSitemapEvents } from '@/lib/server/events/publicEvents'
import { getPublicPkProducts, getSitemapSpecialists } from '@/lib/server/publicData'
import { restaurantSitemap } from '@/lib/server/restaurants'
import { SITE_URL } from '@/lib/site'

// Адрес с перечнем всех языковых версий: так Google показывает каждому посетителю страницу на его языке
const languages = (p: LangPaths) => ({
  languages: Object.fromEntries(Object.entries(hreflang(p)).map(([lang, path]) => [lang, `${SITE_URL}${path}`])),
})

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [specialists, products, events, restaurants, filled, ...intlCards] = await Promise.all([
    getSitemapSpecialists(),
    getPublicPkProducts(),
    getSitemapEvents(),
    restaurantSitemap(),
    getFilledCategories(),
    ...INTL_LANGS.map(getIntlCards),
  ])

  return [
    { url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1, alternates: languages(HOME_PATH) },
    { url: `${SITE_URL}${AGENCY_PATHS.ru}`, changeFrequency: 'monthly', priority: 0.95, alternates: languages(AGENCY_PATHS) },
    ...INTL_LANGS.flatMap((lang, i) => [
      { url: `${SITE_URL}${HOME_PATH[lang]}`, changeFrequency: 'daily' as const, priority: 0.95, alternates: languages(HOME_PATH) },
      { url: `${SITE_URL}${AGENCY_PATHS[lang]}`, changeFrequency: 'monthly' as const, priority: 0.9, alternates: languages(AGENCY_PATHS) },
      { url: `${SITE_URL}${WEDDING_PATHS[lang]}`, changeFrequency: 'monthly' as const, priority: 0.9 },
      // Города: у них только испанская и английская версии
      ...INTL_CITIES.map((c) => {
        const p = cityPaths(c.slug)
        return {
          url: `${SITE_URL}${p[lang]}`,
          changeFrequency: 'monthly' as const,
          priority: 0.85,
          alternates: { languages: { es: `${SITE_URL}${p.es}`, en: `${SITE_URL}${p.en}`, 'x-default': `${SITE_URL}${p.en}` } },
        }
      }),
      ...filled.flatMap((value) => {
        const paths = categoryPaths(value)
        return paths ? [{ url: `${SITE_URL}${paths[lang]}`, changeFrequency: 'weekly' as const, priority: 0.8, alternates: languages(paths) }] : []
      }),
      // Анкеты без перевода описания в карту не попадают
      ...intlCards[i].filter((s) => s.description).map((s) => ({
        url: `${SITE_URL}${profilePaths(s.id)[lang]}`,
        changeFrequency: 'weekly' as const,
        priority: 0.7,
        alternates: languages(profilePaths(s.id)),
      })),
    ]),
    { url: `${SITE_URL}/events`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${SITE_URL}/tickets`, changeFrequency: 'daily', priority: 0.6 },
    { url: `${SITE_URL}/tenders`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/planner`, changeFrequency: 'monthly', priority: 0.75 },
    { url: `${SITE_URL}/courses`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE_URL}/digital`, changeFrequency: 'weekly', priority: 0.65 },
    { url: `${SITE_URL}/wedding`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/wedding/ua`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/pro`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/rules`, changeFrequency: 'monthly', priority: 0.5 },
    ...Object.values(LEGAL_PATHS).flatMap((p) =>
      Object.values(p).map((path) => ({ url: `${SITE_URL}${path}`, changeFrequency: 'yearly' as const, priority: 0.3, alternates: languages(p) }))
    ),
    ...ALL_CATEGORY_SEO.map((c) => ({
      url: `${SITE_URL}/specialists/${c.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    })),
    // Афиша: в карте сайта только города региона, где работает агентство
    ...EVENT_CITIES.filter((c) => isSeoRegion(c.province)).map((c) => ({
      url: `${SITE_URL}/events?city=${encodeURIComponent(c.name)}`,
      changeFrequency: 'daily' as const,
      priority: 0.6,
    })),
    ...EVENT_CATEGORIES.map((c) => ({
      url: `${SITE_URL}/events?category=${encodeURIComponent(c.value)}`,
      changeFrequency: 'daily' as const,
      priority: 0.5,
    })),
    ...specialists.map((s) => ({
      url: `${SITE_URL}/specialist/${s.id}`,
      lastModified: s.moderated_at ? new Date(s.moderated_at) : undefined,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    ...events.map((e) => ({
      url: `${SITE_URL}${eventPath(e.slug)}`,
      lastModified: new Date(e.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.65,
    })),
    ...restaurants.map(r=>({url: SITE_URL+'/restaurant/'+r.slug,lastModified:new Date(r.updated_at),changeFrequency:'weekly' as const,priority:0.7})),
    ...products.map((p) => ({
      url: `${SITE_URL}/${p.kind === 'course' ? 'courses' : 'digital'}/${p.id}`,
      lastModified: new Date(p.created_at),
      changeFrequency: 'monthly' as const,
      priority: 0.55,
    })),
  ]
}
