// Страница категории на испанском и английском, например «Fotógrafos de bodas en Alicante»
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import JsonLd from '@/components/JsonLd'
import SpecialistTile from '@/components/catalog/SpecialistTile'
import { INTL_CATEGORIES, intlCategoryBySlug } from '@/lib/intl/categories'
import { HOME_PATH, categoryPaths, profilePaths, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import { getFilledCategories, getIntlCards } from '@/lib/server/intlData'
import { SITE_REGION_CITIES_ES } from '@/lib/region'
import { SITE_URL } from '@/lib/site'
import { CategoryLinks, intlMetadata } from './HomePage'
import { Enquiry, tileLabels } from './Shell'

export const categoryParams = (lang: IntlLang) => Object.values(INTL_CATEGORIES).map((c) => ({ slug: c[lang].slug }))

export async function categoryMetadata(lang: IntlLang, params: Promise<{ slug: string }>): Promise<Metadata> {
  const cat = intlCategoryBySlug(lang, (await params).slug)
  if (!cat) return { robots: { index: false, follow: false } }
  const t = UI[lang].cat
  const meta = intlMetadata(lang, t.title(cat.many), t.description(cat.many), categoryPaths(cat.value)!)
  // Пустую категорию в поиск не отдаём, пока в ней не появится анкета
  const filled = await getFilledCategories()
  return filled.includes(cat.value) ? meta : { ...meta, robots: { index: false, follow: true } }
}

export default async function IntlCategory({ lang, params }: { lang: IntlLang; params: Promise<{ slug: string }> }) {
  const cat = intlCategoryBySlug(lang, (await params).slug)
  if (!cat) notFound()
  const ui = UI[lang]
  const t = ui.cat
  const [cards, filled] = await Promise.all([getIntlCards(lang), getFilledCategories()])
  const list = cards.filter((s) => s.values.includes(cat.value))
  const url = `${SITE_URL}${categoryPaths(cat.value)![lang]}`
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: t.h1(cat.many),
      description: t.description(cat.many),
      url,
      inLanguage: lang,
      about: { '@type': 'Service', serviceType: cat.many, areaServed: SITE_REGION_CITIES_ES.map((name) => ({ '@type': 'City', name })) },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: list.map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${profilePaths(s.id)[lang]}`, name: s.full_name })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: ui.home, item: `${SITE_URL}${HOME_PATH[lang]}` },
        { '@type': 'ListItem', position: 2, name: cat.many, item: url },
      ],
    },
  ]
  return (
    <>
      <JsonLd data={schema} />
      <header className="az-card space-y-4">
        <h1 className="text-3xl md:text-5xl font-light text-amber-100 leading-tight">{t.h1(cat.many)}</h1>
        <p className="text-sm md:text-base text-zinc-300 leading-relaxed max-w-3xl">{t.intro}</p>
        <a href="#enquiry" className="az-btn is-pri">{ui.home_.cta}</a>
      </header>
      {list.length === 0 ? (
        <p className="az-card text-sm text-zinc-300">{t.empty}</p>
      ) : (
        <div className="az-tiles">
          {list.map((s) => (
            <SpecialistTile key={s.id} spec={s} category={s.category} isTop={s.isTop} isPro={s.isPro} intl={{ ...tileLabels(lang), href: profilePaths(s.id)[lang] }} />
          ))}
        </div>
      )}
      <Enquiry lang={lang} title={t.formTitle} text={ui.home_.formText} />
      <section className="space-y-3">
        <h2 className="text-sm text-zinc-400">{t.others}</h2>
        <CategoryLinks lang={lang} values={filled.filter((v) => v !== cat.value)} />
        <Link href={`${HOME_PATH[lang]}#catalog`} className="inline-block text-xs text-amber-300 underline underline-offset-4">{ui.footer.all}</Link>
      </section>
    </>
  )
}
