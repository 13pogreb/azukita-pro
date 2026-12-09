import { Suspense } from 'react'
import JsonLd from '@/components/JsonLd'
import PkProductClient from '@/components/catalog/PkProductClient'
import { getPublicPkProduct } from '@/lib/server/publicData'
import type { PkProduct } from '@/lib/prokonkurs'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'

type Props = { params: Promise<{ id: string }> }

async function ProKonkursDetailContent({ params }: Props) {
  const { id } = await params
  const product = await getPublicPkProduct(id, 'konkurs')

  const schemas = product
    ? [
        {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.title,
          description: truncate(product.short_description || product.description, 300) || product.title,
          url: `${SITE_URL}/prokonkurs/${id}`,
          image: product.preview_image_url || `${SITE_URL}/opengraph-image`,
          category: product.category,
          brand: { '@type': 'Brand', name: product.seller_name || SITE_NAME },
          offers: {
            '@type': 'Offer',
            price: Number(product.price),
            priceCurrency: product.currency || 'EUR',
            availability: product.is_active ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: `${SITE_URL}/prokonkurs/${id}`,
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Главная', item: SITE_URL },
            { '@type': 'ListItem', position: 2, name: 'AZUKITA Digital', item: `${SITE_URL}/prokonkurs` },
            { '@type': 'ListItem', position: 3, name: product.title, item: `${SITE_URL}/prokonkurs/${id}` },
          ],
        },
      ]
    : null

  return (
    <>
      {schemas && <JsonLd data={schemas} />}
      <PkProductClient
        kind="konkurs"
        id={id}
        initialProduct={product ? (product as PkProduct) : null}
        initialSellerName={product?.seller_name || ''}
      />
    </>
  )
}

export default function ProKonkursProductPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка...
        </div>
      }
    >
      <ProKonkursDetailContent params={params} />
    </Suspense>
  )
}
