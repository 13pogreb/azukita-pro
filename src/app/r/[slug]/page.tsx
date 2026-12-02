import type { Metadata } from 'next'
import { Suspense } from 'react'
import RestaurantClient from './RestaurantClient'
import { getPublicRestaurant } from '@/lib/server/restaurantsData'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const data = await getPublicRestaurant(slug)
  if (!data) return { title: 'Ресторан', robots: { index: false, follow: false } }
  const r = data.restaurant
  const title = `${r.name}${r.city ? ` — ${r.city}` : ''}: меню, афиша, отзывы`
  const description =
    truncate(r.description, 155) ||
    `${r.name}${r.cuisine ? `, ${r.cuisine}` : ''}${r.city ? `, ${r.city}` : ''}. Меню с ценами, афиша и отзывы гостей на AZUKITA PRO.`
  return {
    title,
    description,
    alternates: { canonical: `/r/${slug}` },
    openGraph: {
      type: 'website',
      title: `${r.name} | ${SITE_NAME}`,
      description,
      url: `/r/${slug}`,
      images: r.cover_url ? [{ url: r.cover_url }] : undefined,
    },
    twitter: { card: 'summary_large_image', title: `${r.name} | ${SITE_NAME}`, description },
  }
}

function StructuredData({ data }: { data: NonNullable<Awaited<ReturnType<typeof getPublicRestaurant>>> }) {
  const r = data.restaurant
  const json: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: r.name,
    url: `${SITE_URL}/r/${r.slug}`,
    image: r.cover_url || undefined,
    servesCuisine: r.cuisine || undefined,
    address: r.address ? { '@type': 'PostalAddress', streetAddress: r.address, addressLocality: r.city || undefined, addressCountry: 'ES' } : undefined,
    telephone: r.phone || undefined,
    priceRange: r.price_level ? '€'.repeat(r.price_level) : undefined,
    hasMenu: `${SITE_URL}/r/${r.slug}#menu`,
  }
  const ratings = data.reviews
  if (ratings.length > 0) {
    json.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: (ratings.reduce((a, x) => a + x.rating, 0) / ratings.length).toFixed(1),
      reviewCount: ratings.length,
      bestRating: 5,
      worstRating: 1,
    }
  }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, '\\u003c') }} />
}

async function Content({ params }: Props) {
  const { slug } = await params
  const data = await getPublicRestaurant(slug)
  return (
    <>
      {data && <StructuredData data={data} />}
      <RestaurantClient key={slug} slug={slug} initial={data} />
    </>
  )
}

export default function RestaurantPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка ресторана...
        </div>
      }
    >
      <Content params={params} />
    </Suspense>
  )
}
