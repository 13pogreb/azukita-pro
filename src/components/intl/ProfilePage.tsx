// Анкета специалиста на испанском и английском. Заявка идёт агентству, регистрация не нужна.
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import JsonLd from '@/components/JsonLd'
import OptimizedPhoto from '@/components/OptimizedPhoto'
import Icon from '@/components/ui/Icon'
import { INTL_CATEGORIES } from '@/lib/intl/categories'
import { HOME_PATH, categoryPaths, profilePaths, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import { getIntlProfile, hasCyrillic } from '@/lib/server/intlData'
import { SITE_URL, truncate } from '@/lib/site'
import { intlMetadata } from './HomePage'
import { Enquiry } from './Shell'

type Params = Promise<{ id: string }>

export async function profileMetadata(lang: IntlLang, params: Params): Promise<Metadata> {
  const { id } = await params
  const p = await getIntlProfile(lang, id)
  const t = UI[lang].pro
  if (!p) return { title: { absolute: `${t.notFound} | AZUKITA` }, robots: { index: false, follow: false } }
  const text = p.description && !hasCyrillic(p.description) ? truncate(p.description, 155) : t.fallback(p.name, p.category)
  const meta = intlMetadata(lang, t.title(p.name, p.category, p.places[0] || t.region), text, profilePaths(id), p.avatar_url || undefined)
  // Если перевести описание пока не удалось, страницу в поиск не отдаём: иначе это копия русской
  return hasCyrillic(p.description) ? { ...meta, robots: { index: false, follow: true } } : meta
}

export default async function IntlProfile({ lang, params }: { lang: IntlLang; params: Params }) {
  const { id } = await params
  const p = await getIntlProfile(lang, id)
  if (!p) notFound()
  const ui = UI[lang]
  const t = ui.pro
  const url = `${SITE_URL}${profilePaths(id)[lang]}`
  const ratings = p.reviews.filter((r) => r.rating >= 1 && r.rating <= 5)
  const average = ratings.length ? (ratings.reduce((a, r) => a + r.rating, 0) / ratings.length).toFixed(1) : null
  const mainCat = p.values.find((v) => INTL_CATEGORIES[v])
  const original = <span className="block text-xs text-zinc-500 mb-2">{t.original}</span>
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'ProfessionalService',
      name: p.name,
      url,
      image: p.avatar_url || undefined,
      description: truncate(p.description, 300) || undefined,
      priceRange: p.price,
      serviceType: p.category,
      areaServed: [{ '@type': 'Country', name: 'Spain' }, ...p.places.map((name) => ({ '@type': 'Place', name }))],
      ...(average ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: average, reviewCount: ratings.length, bestRating: 5, worstRating: 1 } } : {}),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { name: ui.home, item: `${SITE_URL}${HOME_PATH[lang]}` },
        ...(mainCat ? [{ name: INTL_CATEGORIES[mainCat][lang].many, item: `${SITE_URL}${categoryPaths(mainCat)![lang]}` }] : []),
        { name: p.name, item: url },
      ].map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })),
    },
  ]
  return (
    <div className="max-w-[760px] mx-auto space-y-5">
      <JsonLd data={schema} />
      <section className="az-card flex flex-col md:flex-row items-center gap-5 text-center md:text-left">
        {p.avatar_url ? (
          <OptimizedPhoto width={224} height={224} sizes="112px" loading="eager" src={p.avatar_url} alt={p.name} className="w-28 h-28 rounded-full object-cover shrink-0" />
        ) : (
          <span className="az-letter w-28 h-28 rounded-full text-[42px] shrink-0">{p.name.charAt(0).toUpperCase()}</span>
        )}
        <div className="space-y-2.5 flex-1 min-w-0">
          <h1 className="text-amber-100 break-words">{p.name}</h1>
          <p className="text-xs text-zinc-400">{[p.category, ...p.places, p.nationwide ? ui.nationwide : null].filter(Boolean).join(' · ')}</p>
          <div className="flex flex-wrap justify-center md:justify-start gap-1.5">
            {p.isPro && <span className="az-tag is-pro"><Icon name="crown" /> AZUKITA PRO</span>}
            {p.isTop && <span className="az-tag is-top"><Icon name="task" /> {ui.tile.top}</span>}
            <span className="az-tag is-ok" title={ui.tile.verifiedTitle}><Icon name="check" /> {ui.tile.verified}</span>
            {average && <span className="az-tag"><Icon name="task" /> {average} ({ratings.length})</span>}
          </div>
          <p className="az-price text-xl">{p.price}</p>
        </div>
      </section>

      <a href="#enquiry" className="az-btn is-pri w-full">
        <Icon name="send" />
        {t.ask}
      </a>

      <section className="az-card space-y-4">
        <h2 className="text-lg text-amber-100">{t.about}</h2>
        <div lang={hasCyrillic(p.description) ? 'ru' : undefined} className="whitespace-pre-wrap text-base">
          {hasCyrillic(p.description) && original}
          {p.description || ui.tile.noText}
        </div>
      </section>

      {p.services.length > 0 && (
        <section className="pt-5 space-y-5">
          <h2 className="text-lg text-amber-100">{t.packages}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {p.services.map((s) => (
              <article key={s.id} className="az-card space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-medium text-amber-100">{s.title}</h3>
                  <span className="az-price whitespace-nowrap">{s.price}</span>
                </div>
                {s.city && <p className="text-[11px] text-zinc-500">{s.city}</p>}
                {s.description && (
                  <div lang={hasCyrillic(s.description) ? 'ru' : undefined} className="text-xs text-zinc-400 leading-relaxed whitespace-pre-line">
                    {hasCyrillic(s.description) && original}
                    {s.description}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {p.photos.length > 0 && (
        <section className="az-card space-y-4">
          <h2 className="text-lg text-amber-100">{t.gallery}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {p.photos.map((src, i) => (
              <div key={`${src}-${i}`} className="rounded-xl overflow-hidden aspect-[4/5] bg-zinc-950">
                <OptimizedPhoto width={640} height={800} sizes="(max-width: 640px) 50vw, 320px" src={src} alt={`${p.name} ${i + 1}`} className="w-full h-full object-contain" />
              </div>
            ))}
          </div>
        </section>
      )}

      {p.reviews.length > 0 && (
        <section className="az-card space-y-4">
          <h2 className="text-lg text-amber-100">{t.reviews} ({p.reviews.length})</h2>
          <div className="divide-y divide-zinc-800">
            {p.reviews.map((r) => (
              <div key={r.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">{r.author}</span>
                  <span className="text-amber-400" aria-label={`${r.rating}/5`}>{'★'.repeat(r.rating)}</span>
                </div>
                {r.comment && <p lang={hasCyrillic(r.comment) ? 'ru' : undefined} className="text-xs text-zinc-400 leading-relaxed">{r.comment}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <Enquiry lang={lang} title={t.formTitle(p.name)} text={t.formText} professional={p.name} />
    </div>
  )
}
