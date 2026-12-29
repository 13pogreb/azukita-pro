// Страница города на испанском и английском: «организация свадеб и праздников в Аликанте» и т. п.
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import JsonLd from '@/components/JsonLd'
import { INTL_CATEGORIES } from '@/lib/intl/categories'
import { INTL_CITIES, cityPaths, findCity } from '@/lib/intl/cities'
import { AGENCY_PATHS, HOME_PATH, WEDDING_PATHS, categoryPaths, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import { getFilledCategories } from '@/lib/server/intlData'
import { SITE_URL } from '@/lib/site'
import { OG_IMAGE, OG_LOCALE } from './HomePage'
import { Enquiry, IntlPage } from './Shell'

const L = {
  es: {
    cta: 'Pedir presupuesto gratis',
    tag: 'Agencia de eventos AZUKITA',
    pros: 'Profesionales para tu evento',
    more: 'Más sobre la agencia',
    weddings: 'Bodas en la Costa Blanca',
    faq: 'Preguntas frecuentes',
    other: 'También trabajamos en',
    form: 'Cuéntanos tu evento',
    formText: 'Te haremos unas preguntas y prepararemos un primer presupuesto.',
  },
  en: {
    cta: 'Get a free quote',
    tag: 'AZUKITA event agency',
    pros: 'Professionals for your event',
    more: 'About our agency',
    weddings: 'Costa Blanca weddings',
    faq: 'Frequently asked questions',
    other: 'We also work in',
    form: 'Tell us about your event',
    formText: 'We will get back to you with a few questions and a first estimate.',
  },
} as const

export const cityParams = () => INTL_CITIES.map((c) => ({ city: c.slug }))

export async function cityMetadata(lang: IntlLang, params: Promise<{ city: string }>): Promise<Metadata> {
  const city = findCity((await params).city)
  if (!city) return {}
  const t = city[lang]
  const paths = cityPaths(city.slug)
  return {
    title: { absolute: t.title },
    description: t.description,
    alternates: { canonical: paths[lang], languages: { es: paths.es, en: paths.en, 'x-default': paths.en } },
    openGraph: { type: 'website', locale: OG_LOCALE[lang], title: t.title, description: t.description, url: paths[lang], images: [{ url: OG_IMAGE, alt: t.h1 }] },
  }
}

export default async function IntlCity({ lang, params }: { lang: IntlLang; params: Promise<{ city: string }> }) {
  const city = findCity((await params).city)
  if (!city) notFound()
  const t = city[lang]
  const l = L[lang]
  const url = `${SITE_URL}${cityPaths(city.slug)[lang]}`
  const cats = (await getFilledCategories()).slice(0, 8)

  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${url}#service`,
      name: t.h1,
      serviceType: lang === 'es' ? 'Organización de bodas y eventos' : 'Wedding and event planning',
      url,
      inLanguage: lang,
      description: t.description,
      provider: { '@id': `${SITE_URL}/#organization` },
      areaServed: { '@type': 'City', name: city.name, containedInPlace: { '@type': 'AdministrativeArea', name: 'Costa Blanca' } },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      url,
      inLanguage: lang,
      mainEntity: t.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: UI[lang].home, item: `${SITE_URL}${HOME_PATH[lang]}` },
        { '@type': 'ListItem', position: 2, name: UI[lang].footer.planning, item: `${SITE_URL}${AGENCY_PATHS[lang]}` },
        { '@type': 'ListItem', position: 3, name: city.name, item: url },
      ],
    },
  ]

  return (
    <IntlPage lang={lang}>
      <JsonLd data={schema} />
      <section className="relative overflow-hidden rounded-[2rem] border border-amber-400/30 bg-[radial-gradient(circle_at_20%_0%,#3b2f12_0%,#141210_55%,#0a0a0a_100%)] px-6 py-10 md:px-12 md:py-14 space-y-5">
        <p className="text-xs text-amber-200/80">{l.tag}</p>
        <h1 className="text-3xl md:text-5xl font-light tracking-wide text-amber-100 leading-tight">{t.h1}</h1>
        {t.intro.map((p) => (
          <p key={p} className="text-sm md:text-base text-zinc-300 max-w-3xl leading-relaxed">{p}</p>
        ))}
        <a href="#enquiry" className="az-btn is-pri">{l.cta}</a>
      </section>

      <section aria-labelledby="places-title" className="space-y-5">
        <h2 id="places-title" className="text-xl md:text-2xl font-light text-amber-100">{t.placesTitle}</h2>
        <ul className="grid sm:grid-cols-2 gap-4">
          {t.places.map((p) => (
            <li key={p} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 text-sm text-zinc-300 leading-relaxed">{p}</li>
          ))}
        </ul>
        <p className="text-sm text-zinc-400">
          <Link href={AGENCY_PATHS[lang]} hrefLang={lang} className="text-amber-300 underline underline-offset-4">{l.more}</Link>
          {' · '}
          <Link href={WEDDING_PATHS[lang]} hrefLang={lang} className="text-amber-300 underline underline-offset-4">{l.weddings}</Link>
        </p>
      </section>

      {cats.length > 0 && (
        <section aria-labelledby="pros-title" className="space-y-4">
          <h2 id="pros-title" className="text-xl md:text-2xl font-light text-amber-100">{l.pros}</h2>
          <ul className="flex flex-wrap gap-2">
            {cats.map((c) => {
              const paths = categoryPaths(c)
              return paths && (
                <li key={c}>
                  <Link href={paths[lang]} hrefLang={lang} className="inline-block rounded-full border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:border-amber-400 hover:text-amber-300 transition">
                    {INTL_CATEGORIES[c][lang].many}
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <Enquiry lang={lang} title={l.form} text={l.formText} />

      <section aria-labelledby="faq-title" className="space-y-4">
        <h2 id="faq-title" className="text-xl md:text-2xl font-light text-amber-100">{l.faq}</h2>
        <div className="space-y-3">
          {t.faq.map((f) => (
            <details key={f.q} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
              <summary className="cursor-pointer text-zinc-100 font-medium">{f.q}</summary>
              <p className="mt-3 text-sm text-zinc-400 leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <nav aria-label={l.other} className="text-sm text-zinc-400">
        {l.other}:{' '}
        {INTL_CITIES.filter((c) => c.slug !== city.slug).map((c, i) => (
          <span key={c.slug}>
            {i > 0 && ' · '}
            <Link href={cityPaths(c.slug)[lang]} hrefLang={lang} className="text-amber-300 hover:underline">{c.name}</Link>
          </span>
        ))}
      </nav>
    </IntlPage>
  )
}
