import type { Metadata } from 'next'
import { Suspense } from 'react'
import SpecialistClient from './SpecialistClient'
import JsonLd from '@/components/JsonLd'
import { getPublicSpecialist } from '@/lib/server/publicData'
import { hreflang, profilePaths } from '@/lib/intl/core'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'
import { categoryBySlug, categorySlug, parseCategories } from '@/lib/categories'

type Props = { params: Promise<{ id: string }> }

function locationPhrase(s: NonNullable<Awaited<ReturnType<typeof getPublicSpecialist>>>['specialist']): string {
  const cities = (s.work_cities || []).filter(Boolean)
  if (s.nationwide) return 'по всей Испании'
  if (cities.length > 0 && s.work_province) return `${cities[0]} (${s.work_province}, Испания)`
  if (cities.length > 0) return `${cities[0]}, Испания`
  if (s.work_province) return `${s.work_province}, Испания`
  return 'в Испании'
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const data = await getPublicSpecialist(id)
  if (!data) {
    // Анкета не опубликована (на проверке или не существует) — не показываем её в поиске.
    return { title: 'Специалист', robots: { index: false, follow: false } }
  }

  const s = data.specialist
  const name = s.full_name || 'Специалист'
  const categories = parseCategories(s.category).join(', ')
  const where = locationPhrase(s)
  const title = categories ? `${name} — ${categories} (${where})` : `${name} — ${where}`
  const description =
    truncate(s.description, 155) ||
    `${categories || 'Специалист'} ${name} (${where}): услуги, цены, портфолио и отзывы. Заявка онлайн через AZUKITA PRO.`
  const ogTitle = `${name} | ${SITE_NAME}`

  return {
    title,
    description,
    alternates: { canonical: `/specialist/${id}`, languages: hreflang(profilePaths(id)) },
    openGraph: {
      type: 'profile',
      title: ogTitle,
      description,
      url: `/specialist/${id}`,
      images: [{ url: `/specialist/${id}/opengraph-image`, width: 1200, height: 630, alt: ogTitle }],
    },
    twitter: { card: 'summary_large_image', title: ogTitle, description },
  }
}

// Разметка для Google и AI: профиль, география по Испании, пакеты услуг, рейтинг и хлебные крошки.
function StructuredData({ id, data }: { id: string; data: NonNullable<Awaited<ReturnType<typeof getPublicSpecialist>>> }) {
  const s = data.specialist
  const categories = parseCategories(s.category)
  const primaryCat = categories[0]
  const ratings = data.reviews.filter((r) => r.rating >= 1 && r.rating <= 5)

  const areaServed: Record<string, unknown>[] = [{ '@type': 'Country', name: s.work_country || 'Spain' }]
  if (s.work_province) areaServed.push({ '@type': 'AdministrativeArea', name: s.work_province })
  ;(s.work_cities || []).forEach((city) => {
    if (city) areaServed.push({ '@type': 'City', name: city })
  })

  const serviceJson: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: s.full_name,
    url: `${SITE_URL}/specialist/${id}`,
    description: truncate(s.description, 300) || undefined,
    image: s.avatar_url || `${SITE_URL}/specialist/${id}/opengraph-image`,
    areaServed,
    priceRange: s.price || undefined,
    serviceType: categories.length ? categories : undefined,
  }

  if (data.services.length > 0) {
    serviceJson.hasOfferCatalog = {
      '@type': 'OfferCatalog',
      name: `Услуги: ${s.full_name}`,
      itemListElement: data.services.map((srv) => ({
        '@type': 'Offer',
        name: srv.title,
        description: srv.description || undefined,
        priceSpecification: srv.price_label ? { '@type': 'PriceSpecification', description: srv.price_label } : undefined,
        itemOffered: {
          '@type': 'Service',
          name: srv.title,
          serviceType: srv.category,
          areaServed: srv.city ? { '@type': 'City', name: srv.city } : areaServed,
        },
      })),
    }
  }

  if (ratings.length > 0) {
    serviceJson.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: (ratings.reduce((a, r) => a + r.rating, 0) / ratings.length).toFixed(1),
      reviewCount: ratings.length,
      bestRating: 5,
      worstRating: 1,
    }
  }

  const breadcrumbItems: Record<string, unknown>[] = [
    { '@type': 'ListItem', position: 1, name: 'Главная', item: SITE_URL },
  ]
  const primaryCatSeo = primaryCat ? categoryBySlug(primaryCat) : null
  if (primaryCatSeo) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: primaryCatSeo.value,
      item: `${SITE_URL}/specialists/${categorySlug(primaryCatSeo.value)}`,
    })
  } else {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: 'Организация под ключ',
      item: `${SITE_URL}/#turnkey`,
    })
  }
  breadcrumbItems.push({
    '@type': 'ListItem',
    position: 3,
    name: s.full_name || 'Специалист',
    item: `${SITE_URL}/specialist/${id}`,
  })

  const breadcrumbJson: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems,
  }

  return <JsonLd data={[serviceJson, breadcrumbJson]} />
}

async function SpecialistContent({ params }: Props) {
  const { id } = await params
  const data = await getPublicSpecialist(id)
  return (
    <>
      {data && <StructuredData id={id} data={data} />}
      <SpecialistClient key={id} id={id} initial={data} />
    </>
  )
}

export default function SpecialistPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка профиля...
        </div>
      }
    >
      <SpecialistContent params={params} />
    </Suspense>
  )
}
