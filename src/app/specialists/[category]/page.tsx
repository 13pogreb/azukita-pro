import { AGENCY_PATH } from '@/lib/agency'
import { SITE_REGION_CITIES_ES } from '@/lib/region'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { Suspense } from 'react'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import Icon from '@/components/ui/Icon'
import SpecialistTile from '@/components/catalog/SpecialistTile'
import { ALL_CATEGORY_SEO, CATEGORY_GROUPS, categoryBySlug, parseCategories } from '@/lib/categories'
import { categoryPaths, hreflang } from '@/lib/intl/core'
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
  // Испанская и английская версии есть в поиске, только когда в категории есть анкеты
  const paths = categoryPaths(cat.value)
  const filled = (await getPublicCategorySpecialists(cat.value)).specialists.length > 0
  const ogTitle = `${cat.plural} в Испании | ${SITE_NAME}`
  return {
    title: cat.title,
    description: cat.description,
    alternates: { canonical, ...(paths && filled ? { languages: hreflang(paths) } : {}) },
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

      <header className="az-card space-y-5">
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
            <Icon name="bolt" /> Запустить тендер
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
            <Icon name="cal" /> Планер праздника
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
          <div className="az-tiles">
            {specialists.map((spec) => (
              <SpecialistTile
                key={spec.id}
                spec={spec}
                category={parseCategories(spec.category).join(', ') || cat.label}
                isTop={Boolean(flags[spec.id]?.isTop)}
                isPro={Boolean(flags[spec.id]?.isPro)}
                cashback={cashback[spec.id]}
                location={geographyLabel(spec)}
              />
            ))}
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
