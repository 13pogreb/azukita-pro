// Главная на испанском и английском
import type { Metadata } from 'next'
import Link from 'next/link'
import JsonLd from '@/components/JsonLd'
import OptimizedPhoto from '@/components/OptimizedPhoto'
import WeddingVideo from '@/components/WeddingVideo'
import Icon from '@/components/ui/Icon'
import { INTL_CATEGORIES } from '@/lib/intl/categories'
import { AGENCY_PATHS, HOME_PATH, WEDDING_PATHS, categoryPaths, hreflang, profilePaths, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import { getFilledCategories, getIntlAgency, getIntlCards } from '@/lib/server/intlData'
import { SITE_URL } from '@/lib/site'
import IntlCatalog from './IntlCatalog'
import { Enquiry, IntlPage } from './Shell'

export const OG_LOCALE: Record<IntlLang, string> = { es: 'es_ES', en: 'en_GB' }
export const OG_IMAGE = '/wedding-assets/img_0971.jpg'

export function intlMetadata(lang: IntlLang, title: string, description: string, paths: Record<'ru' | 'es' | 'en', string>, image = OG_IMAGE): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: paths[lang], languages: hreflang(paths) },
    openGraph: { type: 'website', locale: OG_LOCALE[lang], title, description, url: paths[lang], images: [{ url: image, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

export const homeMetadata = (lang: IntlLang) => intlMetadata(lang, UI[lang].home_.title, UI[lang].home_.description, HOME_PATH)

export default async function IntlHome({ lang }: { lang: IntlLang }) {
  const t = UI[lang].home_
  const [cards, agency, filled] = await Promise.all([getIntlCards(lang), getIntlAgency(lang), getFilledCategories()])
  const schema: Record<string, unknown>[] = [
    { '@context': 'https://schema.org', '@type': 'WebPage', url: `${SITE_URL}${HOME_PATH[lang]}`, name: t.title, description: t.description, inLanguage: lang, about: { '@id': `${SITE_URL}/#organization` } },
  ]
  if (cards.length > 0) {
    schema.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: t.list,
      numberOfItems: cards.length,
      itemListElement: cards.slice(0, 50).map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${profilePaths(s.id)[lang]}`, name: s.full_name })),
    })
  }

  return (
    <IntlPage lang={lang}>
      <JsonLd data={schema} />
      <div className="relative overflow-hidden rounded-3xl min-h-[460px] p-[22px] md:min-h-[440px] md:p-6 flex flex-col justify-end">
        <WeddingVideo />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/25" />
        <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-5">
          <h1 className="max-w-[18em] text-[#fef3c6]">{t.h1}</h1>
          <a href="#enquiry" className="az-btn is-pri self-end shrink-0">
            <Icon name="send" />
            {t.cta}
          </a>
        </div>
      </div>

      <section aria-labelledby="how-title" className="space-y-4">
        <div className="space-y-1 px-1">
          <h2 id="how-title" className="text-xl md:text-2xl text-amber-100">{t.how}</h2>
          <p className="text-xs text-zinc-400">{t.howNote}</p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <article className="az-card flex flex-col gap-4">
            <p className="text-xs text-amber-300">{t.fullTag}</p>
            <h3 className="text-lg text-amber-100">{t.fullTitle}</h3>
            <p className="text-sm text-zinc-300 leading-relaxed">{t.fullText}</p>
            <Link href={AGENCY_PATHS[lang]} className="text-xs text-amber-300 underline underline-offset-4">{t.fullMore}</Link>
            {agency && (
              <Link href={profilePaths(agency.id)[lang]} className="flex items-center gap-4 rounded-2xl bg-zinc-800/60 p-4">
                {agency.avatar_url && <OptimizedPhoto src={agency.avatar_url} alt="" width={112} height={112} sizes="56px" className="w-14 h-14 rounded-full object-cover shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-zinc-100">{agency.full_name}</span>
                  <span className="text-xs text-zinc-400 line-clamp-2">{agency.description}</span>
                </span>
                <Icon name="next" />
              </Link>
            )}
            <Link href={WEDDING_PATHS[lang]} className="flex items-center justify-between rounded-2xl border border-amber-500/30 p-4 text-sm text-amber-100">
              {t.wedding}
              <Icon name="next" />
            </Link>
            <a href="#enquiry" className="az-btn is-pri mt-auto">
              <Icon name="send" />
              {t.quote}
            </a>
          </article>
          <article className="az-card flex flex-col gap-4">
            <p className="text-xs text-zinc-400">{t.ownTag} · {t.ownNote}</p>
            <h3 className="text-lg text-amber-100">{t.ownTitle}</h3>
            <p className="text-sm text-zinc-300 leading-relaxed">{t.ownText}</p>
            <ul className="space-y-3 text-sm text-zinc-300">
              {t.ownPoints.map((p) => (
                <li key={p} className="flex gap-3">
                  <Icon name="check" className="az-ii text-amber-300 shrink-0" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
            <a href="#catalog" className="az-btn mt-auto">
              <Icon name="friends" />
              {t.browse}
            </a>
          </article>
        </div>
      </section>

      <IntlCatalog lang={lang} cards={cards} />

      {filled.length > 0 && (
        <section aria-labelledby="cats-title" className="space-y-3">
          <h2 id="cats-title" className="text-sm text-zinc-400">{t.byCat}</h2>
          <CategoryLinks lang={lang} values={filled} />
        </section>
      )}

      <Enquiry lang={lang} title={t.formTitle} text={t.formText} />
    </IntlPage>
  )
}

export function CategoryLinks({ lang, values }: { lang: IntlLang; values: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {values.map((v) => {
        const paths = categoryPaths(v)
        return paths && (
          <Link key={v} href={paths[lang]} className="rounded-full border border-zinc-800 bg-zinc-950/70 hover:border-amber-500/50 px-3.5 py-2 text-xs text-zinc-300 transition">
            {INTL_CATEGORIES[v][lang].many}
          </Link>
        )
      })}
    </div>
  )
}
