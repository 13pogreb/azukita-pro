import type { Metadata } from 'next'
import { getPublicPkProduct } from '@/lib/server/publicData'
import { truncate } from '@/lib/site'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const product = await getPublicPkProduct(id, 'konkurs')
  if (!product) return { title: 'AZUKITA Digital', robots: { index: false, follow: false } }

  const description = truncate(product.short_description || product.description, 155) || `${product.title} — AZUKITA Digital на AZUKITA PRO.`
  const ogTitle = `${product.title} | AZUKITA Digital`
  const image = product.preview_image_url || '/opengraph-image'
  return {
    title: `${product.title} — AZUKITA Digital`,
    description,
    alternates: { canonical: `/prokonkurs/${id}` },
    openGraph: {
      title: ogTitle,
      description,
      url: `/prokonkurs/${id}`,
      images: product.preview_image_url
        ? [{ url: image }]
        : [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
    },
    twitter: { card: 'summary_large_image', title: ogTitle, description, images: [image] },
  }
}

export default function ProKonkursProductLayout({ children }: { children: React.ReactNode }) {
  return children
}
