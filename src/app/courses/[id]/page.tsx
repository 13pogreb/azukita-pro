import { Suspense } from 'react'
import JsonLd from '@/components/JsonLd'
import PkProductClient from '@/components/catalog/PkProductClient'
import { getPublicPkProduct } from '@/lib/server/publicData'
import type { PkProduct } from '@/lib/prokonkurs'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'

type Props = { params: Promise<{ id: string }> }

async function CourseDetailContent({ params }: Props) {
  const { id } = await params
  const course = await getPublicPkProduct(id, 'course')

  const schemas = course
    ? [
        {
          '@context': 'https://schema.org',
          '@type': 'Course',
          name: course.title,
          description: truncate(course.short_description || course.description, 300) || course.title,
          url: `${SITE_URL}/courses/${id}`,
          image: course.preview_image_url || `${SITE_URL}/opengraph-image`,
          courseMode: course.format === 'Онлайн' ? 'online' : 'onsite',
          provider: {
            '@type': course.seller_name ? 'Person' : 'Organization',
            name: course.seller_name || SITE_NAME,
          },
          offers: {
            '@type': 'Offer',
            price: Number(course.price),
            priceCurrency: course.currency || 'EUR',
            availability: course.is_active ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: `${SITE_URL}/courses/${id}`,
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Главная', item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: 'Курсы для специалистов', item: `${SITE_URL}/courses` },
            { '@type': 'ListItem', position: 3, name: course.title, item: `${SITE_URL}/courses/${id}` },
          ],
        },
      ]
    : null

  return (
    <>
      {schemas && <JsonLd data={schemas} />}
      <PkProductClient
        kind="course"
        id={id}
        initialProduct={course ? (course as PkProduct) : null}
        initialSellerName={course?.seller_name || ''}
      />
    </>
  )
}

export default function CourseDetailPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка...
        </div>
      }
    >
      <CourseDetailContent params={params} />
    </Suspense>
  )
}
