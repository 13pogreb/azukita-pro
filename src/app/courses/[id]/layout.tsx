import type { Metadata } from 'next'
import { getPublicPkProduct } from '@/lib/server/publicData'
import { truncate } from '@/lib/site'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const course = await getPublicPkProduct(id)
  if (!course) return { title: 'Курсы для специалистов', robots: { index: false, follow: false } }

  const description = truncate(course.short_description, 155) || `${course.title} — курс на AZUKITA PRO.`
  return {
    title: `${course.title} — Курсы для специалистов`,
    description,
    alternates: { canonical: `/courses/${id}` },
    openGraph: {
      title: `${course.title} | Курсы для специалистов`,
      description,
      url: `/courses/${id}`,
      images: course.preview_image_url
        ? [{ url: course.preview_image_url }]
        : [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
    },
  }
}

export default function CourseLayout({ children }: { children: React.ReactNode }) {
  return children
}
