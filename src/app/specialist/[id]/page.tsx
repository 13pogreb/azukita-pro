import type { Metadata } from 'next'
import { Suspense } from 'react'
import SpecialistClient from './SpecialistClient'
import { getPublicSpecialist } from '@/lib/server/publicData'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'
import { parseCategories } from '@/lib/categories'

type Props = { params: Promise<{ id: string }> }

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
  const title = categories ? `${name} — ${categories} на Costa Blanca` : `${name} — Costa Blanca`
  const description =
    truncate(s.description, 155) ||
    `${categories || 'Специалист'} ${name}: услуги, цены, фото и отзывы. Заявка онлайн через AZUKITA PRO.`

  return {
    title,
    description,
    alternates: { canonical: `/specialist/${id}` },
    openGraph: {
      type: 'profile',
      title: `${name} | ${SITE_NAME}`,
      description,
      url: `/specialist/${id}`,
    },
    twitter: { card: 'summary_large_image', title: `${name} | ${SITE_NAME}`, description },
  }
}

// Разметка для Google: имя, фото, описание, рейтинг. Без телефонов и других контактов.
function StructuredData({ id, data }: { id: string; data: NonNullable<Awaited<ReturnType<typeof getPublicSpecialist>>> }) {
  const s = data.specialist
  const ratings = data.reviews.filter((r) => r.rating >= 1 && r.rating <= 5)
  const json: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: s.full_name,
    url: `${SITE_URL}/specialist/${id}`,
    description: truncate(s.description, 300) || undefined,
    image: s.avatar_url || undefined,
    areaServed: 'Costa Blanca, Spain',
    priceRange: s.price || undefined,
  }
  if (ratings.length > 0) {
    json.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: (ratings.reduce((a, r) => a + r.rating, 0) / ratings.length).toFixed(1),
      reviewCount: ratings.length,
      bestRating: 5,
      worstRating: 1,
    }
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, '\\u003c') }}
    />
  )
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
