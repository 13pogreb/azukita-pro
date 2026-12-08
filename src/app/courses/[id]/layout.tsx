import type { Metadata } from 'next'
import { getPublicPkProduct } from '@/lib/server/publicData'
import { truncate } from '@/lib/site'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const course = await getPublicPkProduct(id, 'course')
  if (!course) return { title: 'Курсы для специалистов', robots: { index: false, follow: false } }

  const description = truncate(course.short_description || course.description, 155) || `${course.title} — курс на AZUKITA PRO.`
  const ogTitle = `${course.title} | Курсы для специалистов`
  const image = course.preview_image_url || '/opengraph-image'
  return {
    title: `${course.title} — Курсы для специалистов`,
    description,
    alternates: { canonical: `/courses/${id}` },
    openGraph: {
      title: ogTitle,
      description,
      url: `/courses/${id}`,
      images: course.preview_image_url
        ? [{ url: image }]
        : [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
    },
    twitter: { card: 'summary_large_image', title: ogTitle, description, images: [image] },
  }
}

export default function CourseLayout({ children }: { children: React.ReactNode }) {
  return children
}
