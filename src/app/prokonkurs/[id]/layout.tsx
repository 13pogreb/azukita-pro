import type { Metadata } from 'next'
import { getPublicPkProduct } from '@/lib/server/publicData'
import { truncate } from '@/lib/site'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const product = await getPublicPkProduct(id)
  if (!product) return { title: 'ПроКонкурс', robots: { index: false, follow: false } }

  const description = truncate(product.short_description, 155) || `${product.title} — ПроКонкурс на AZUKITA PRO.`
  return {
    title: `${product.title} — ПроКонкурс`,
    description,
    alternates: { canonical: `/prokonkurs/${id}` },
    openGraph: {
      title: `${product.title} | ПроКонкурс`,
      description,
      url: `/prokonkurs/${id}`,
      images: product.preview_image_url
        ? [{ url: product.preview_image_url }]
        : [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
    },
  }
}

export default function ProKonkursProductLayout({ children }: { children: React.ReactNode }) {
  return children
}
