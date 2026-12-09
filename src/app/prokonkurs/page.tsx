import { Suspense } from 'react'
import JsonLd from '@/components/JsonLd'
import PkCatalogClient from '@/components/catalog/PkCatalogClient'
import { getPublicPkCatalog } from '@/lib/server/publicData'
import type { PkProduct } from '@/lib/prokonkurs'
import { SITE_URL, truncate } from '@/lib/site'

async function ProKonkursContent() {
  const catalog = await getPublicPkCatalog('konkurs')
  const products = catalog ? (catalog.products as PkProduct[]) : null
  const authors = catalog?.authors || {}

  const itemList =
    products && products.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'AZUKITA Digital — конкурсы, игры, караоке, квизы и сценарии — AZUKITA PRO',
          url: `${SITE_URL}/prokonkurs`,
          numberOfItems: products.length,
          itemListElement: products.map((p, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            url: `${SITE_URL}/prokonkurs/${p.id}`,
            name: p.title,
            ...(p.short_description ? { description: truncate(p.short_description, 140) } : {}),
          })),
        }
      : null

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <PkCatalogClient kind="konkurs" initialProducts={products} initialAuthors={authors} />
    </>
  )
}

export default function ProKonkursPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка...
        </div>
      }
    >
      <ProKonkursContent />
    </Suspense>
  )
}
