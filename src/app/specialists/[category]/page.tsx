import { AGENCY_PATH } from '@/lib/agency'
import { SITE_REGION_CITIES_ES } from '@/lib/region'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { Suspense } from 'react'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import OptimizedPhoto from '@/components/OptimizedPhoto'
import { ALL_CATEGORY_SEO, CATEGORY_GROUPS, categoryBySlug, parseCategories } from '@/lib/categories'
import { geographyLabel } from '@/lib/geography'
import { getPublicCategorySpecialists } from '@/lib/server/publicData'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'

type Props = { params: Promise<{ category: string }> }

export function generateStaticParams() {
  return ALL_CATEGORY_SEO.map((c) => ({ category: c.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params
  const cat = categoryBySlug(category)
  if (!cat) {
    return { title: 'Категория не найдена', robots: { index: false, follow: false } }
  }
  const canonical = `/specialists/${cat.slug}`
  const ogTitle = `${cat.plural} в Испании | ${SITE_NAME}`
  return {
    title: cat.title,
    description: cat.description,
    alternates: { canonical },
    openGraph: {
      type: 'website',
      title: ogTitle,
      description: cat.description,
      url: canonical,
      images: [{ url: `/specialists/${cat.slug}/opengraph-image`, width: 1200, height: 630, alt: ogTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description: cat.description,
      images: [`/specialists/${cat.slug}/opengraph-image`],
    },
  }
}

async function CategoryContent({ params }: Props) {
  const { category } = await params
  const decoded = decodeURIComponent(category).trim().toLowerCase()
  if (decoded === 'organizator' || decoded === 'организатор') {
    permanentRedirect(AGENCY_PATH)
  }
  const cat = categoryBySlug(category)
  if (!cat) notFound()

  const { specialists, cashback, flags } = await getPublicCategorySpecialists(cat.value)

  const currentGroup = CATEGORY_GROUPS.find((g) => g.values.includes(cat.value))
  const relatedValues = currentGroup
    ? currentGroup.values.filter((v) => v !== cat.value)
    : []
  const relatedCats = relatedValues
    .map((v) => ALL_CATEGORY_SEO.find((c) => c.value === v))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))

  const canonicalUrl = `${SITE_URL}/specialists/${cat.slug}`

  const schemas: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: cat.h1,
      description: cat.description,
      url: canonicalUrl,
      inLanguage: 'ru',
      about: {
        '@type': 'Service',
        serviceType: cat.plural,
        areaServed: [
          { '@type': 'AdministrativeArea', name: 'Costa Blanca' },
          ...SITE_REGION_CITIES_ES.map((name) => ({ '@type': 'City', name })),
          { '@type': 'Country', name: 'Spain' },
        ],
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Каталог специалистов', item: `${SITE_URL}/#catalog` },
        { '@type': 'ListItem', position: 3, name: cat.plural, item: canonicalUrl },
      ],
    },
  ]

  if (specialists.length > 0) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: cat.h1,
      url: canonicalUrl,
      numberOfItems: specialists.length,
      itemListElement: specialists.slice(0, 50).map((s, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${SITE_URL}/specialist/${s.id}`,
        name: s.full_name || cat.label,
        ...(s.avatar_url ? { image: s.avatar_url } : {}),
        ...(s.description ? { description: truncate(s.description, 140) } : {}),
      })),
    })
  }

  return (
    <>
      <JsonLd data={schemas} />

      <nav aria-label="Хлебные крошки" className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
        <Link href="/" className="hover:text-amber-300 transition">
          Главная
        </Link>
        <span>/</span>
        <Link href="/#catalog" className="hover:text-amber-300 transition">
          Каталог специалистов
        </Link>
        <span>/</span>
        <span className="text-zinc-300">{cat.plural}</span>
      </nav>

      <header className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-zinc-900/70 to-zinc-950 p-6 md:p-12 space-y-5">
        <div className="text-[10px] uppercase tracking-[0.35em] text-amber-300/80">
          AZUKITA PRO · Вся Испания
        </div>
        <h1 className="text-3xl md:text-5xl font-light tracking-wide text-amber-100 leading-tight">
          {cat.h1}
        </h1>
        <p className="text-sm md:text-base text-zinc-300 leading-relaxed max-w-3xl">
          {cat.intro}
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href={`/tenders?category=${encodeURIComponent(cat.value)}`}
            className="px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider transition"
          >
            ⚡ Запустить тендер
          </Link>
          <Link
            href={`/?category=${encodeURIComponent(cat.value)}#catalog`}
            className="px-6 py-3 rounded-full border border-amber-500/40 hover:border-amber-400 text-amber-100 text-xs uppercase tracking-wider transition"
          >
            Открыть с фильтрами
          </Link>
          <Link
            href="/planner"
            className="px-6 py-3 rounded-full border border-zinc-700 hover:border-zinc-500 text-zinc-300 text-xs uppercase tracking-wider transition"
          >
            🎉 Планер праздника
          </Link>
        </div>
      </header>

      <section aria-label={`Список специалистов: ${cat.plural}`} className="space-y-6">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm uppercase tracking-[0.2em] text-zinc-400 font-medium">
            {cat.plural} в каталоге
          </h2>
          <span className="text-xs text-zinc-500 uppercase tracking-widest">
            Найдено: {specialists.length}
          </span>
        </div>

        {specialists.length === 0 ? (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-8 md:p-12 text-center space-y-4">
            <p className="text-zinc-300 text-base">
              В категории «{cat.label}» анкеты ещё пополняются или временно скрыты.
            </p>
            <p className="text-xs text-zinc-500 max-w-xl mx-auto leading-relaxed">
              Вы можете запустить быстрый тендер — мы разошлём вашу заявку подходящим специалистам по всей Испании, или посмотреть смежные направления в общем каталоге.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href={`/tenders?category=${encodeURIComponent(cat.value)}`}
                className="px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider transition"
              >
                Создать тендер
              </Link>
              <Link
                href="/#catalog"
                className="px-6 py-3 rounded-full border border-zinc-700 hover:border-zinc-500 text-zinc-200 text-xs uppercase tracking-wider transition"
              >
                Все специалисты
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {specialists.map((spec) => {
              const st = flags[spec.id] || { isPro: false, isTop: false }
              const geo = geographyLabel(spec)
              const cb = cashback[spec.id]

              return (
                <div
                  key={spec.id}
                  className={`bg-zinc-900/60 border rounded-3xl p-6 backdrop-blur-sm transition duration-300 flex flex-col justify-between space-y-6 relative overflow-hidden ${
                    st.isTop
                      ? 'border-amber-500/80 shadow-xl shadow-amber-500/10 bg-gradient-to-b from-amber-500/5 via-zinc-900/60 to-zinc-900/60'
                      : 'border-zinc-800/80 hover:border-zinc-700'
                  }`}
                >
                  {st.isTop && (
                    <div
                      className={`absolute top-0 right-0 font-bold text-[10px] uppercase tracking-widest px-4 py-1.5 rounded-bl-2xl shadow-lg z-10 ${
                        st.isPro
                          ? 'bg-gradient-to-l from-amber-300 via-yellow-200 to-amber-400 text-zinc-950'
                          : 'bg-gradient-to-l from-amber-500 to-amber-400 text-zinc-950'
                      }`}
                    >
                      {st.isPro ? '👑 AZUKITA PRO' : '⭐ ТОП ПРОФИЛЬ'}
                    </div>
                  )}

                  <div className={`space-y-4 ${st.isTop ? 'pt-4' : ''}`}>
                    <div className="flex items-start gap-4">
                      {spec.avatar_url ? (
                        <OptimizedPhoto
                          width={128}
                          height={128}
                          sizes="64px"
                          src={spec.avatar_url}
                          loading="lazy"
                          decoding="async"
                          alt={spec.full_name || cat.label}
                          className={`w-16 h-16 rounded-full object-cover shadow-md shrink-0 ${
                            st.isTop ? 'border-2 border-amber-400' : 'border border-zinc-700'
                          }`}
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-zinc-800 flex items-center justify-center text-[10px] text-zinc-500 border border-zinc-700 shrink-0">
                          Нет фото
                        </div>
                      )}

                      <div className="flex flex-col items-start min-w-0 flex-1">
                        <span className="inline-block text-[9px] uppercase tracking-[0.2em] text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/20 mb-1.5">
                          {parseCategories(spec.category).join(', ') || cat.label}
                        </span>

                        <h3 className="text-lg font-medium text-zinc-100 leading-tight break-words w-full">
                          {spec.full_name}
                        </h3>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {st.isPro && (
                            <span className="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full whitespace-nowrap bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-zinc-950 border border-amber-200 shadow-md shadow-amber-500/30">
                              👑 AZUKITA PRO
                            </span>
                          )}
                          {st.isTop && (
                            <span className="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full whitespace-nowrap bg-amber-500/15 text-amber-300 border border-amber-500/40">
                              ⭐ Топ
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 text-[10px] rounded-full whitespace-nowrap bg-blue-500/15 text-blue-300 border border-blue-500/30">
                            ✓ Проверен
                          </span>
                        </div>
                      </div>
                    </div>

                    {geo && <p className="text-[11px] text-zinc-500">📍 {geo}</p>}

                    <p className="text-xs text-zinc-400 line-clamp-3 font-light leading-relaxed">
                      {spec.description || 'Описание программы и услуг пока не добавлено.'}
                    </p>
                  </div>

                  <div className="border-t border-zinc-800/80 pt-4 flex items-center justify-between gap-2">
                    <div className="flex flex-col items-start gap-1.5 min-w-0">
                      <span className="text-sm font-bold text-emerald-400 font-mono truncate max-w-full">
                        {spec.price || 'Цена по запросу'}
                      </span>
                      {cb != null && (
                        <span className="bg-amber-500/15 text-amber-300 text-[10px] px-2.5 py-0.5 rounded-full border border-amber-500/40 inline-flex items-center gap-1 whitespace-nowrap shadow-sm font-medium">
                          💰 {cb}% кэшбэк
                        </span>
                      )}
                    </div>

                    <Link
                      href={`/specialist/${spec.id}`}
                      className={`px-5 py-2.5 text-xs uppercase tracking-widest rounded-full transition font-medium shadow-md shrink-0 whitespace-nowrap ${
                        st.isTop
                          ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                      }`}
                    >
                      Подробнее →
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-zinc-800/80 bg-zinc-900/30 p-6 md:p-8 space-y-5">
        <div className="space-y-2">
          <h2 className="text-lg font-light text-amber-100">
            Как заказать услугу в категории «{cat.label}» в Испании
          </h2>
          <p className="text-xs md:text-sm text-zinc-400 leading-relaxed">
            Все анкеты в каталоге AZUKITA PRO проходят ручную проверку администратором. Вы можете изучить портфолио, отзывы и пакеты услуг, пообщаться со специалистом во встроенном чате и безопасно забронировать дату через Stripe. Основной регион — Коста-Бланка и Валенсия (Аликанте, Торревьеха, Бенидорм, Алтея, Эльче, Валенсия); многие специалисты выезжают и в другие города Испании.
          </p>
        </div>

        {relatedCats.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-zinc-800/80">
            <div className="text-xs uppercase tracking-wider text-zinc-500">Другие специалисты рядом</div>
            <div className="flex flex-wrap gap-2">
              {relatedCats.map((rel) => (
                <Link
                  key={rel.slug}
                  href={`/specialists/${rel.slug}`}
                  className="rounded-full border border-zinc-800 bg-zinc-950 hover:border-amber-500/50 hover:text-amber-200 px-3.5 py-1.5 text-xs text-zinc-300 transition"
                >
                  {rel.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>
    </>
  )
}

export default function CategoryLandingPage({ params }: Props) {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="p-6 md:p-16 space-y-10 max-w-6xl mx-auto w-full">
        <Suspense
          fallback={
            <div className="py-24 text-center text-xs uppercase tracking-widest text-zinc-500">
              Загрузка категории...
            </div>
          }
        >
          <CategoryContent params={params} />
        </Suspense>
      </div>
      <Footer />
    </main>
  )
}
