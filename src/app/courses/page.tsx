import { Suspense } from 'react'
import JsonLd from '@/components/JsonLd'
import PkCatalogClient from '@/components/catalog/PkCatalogClient'
import { getPublicPkCatalog } from '@/lib/server/publicData'
import type { PkProduct } from '@/lib/prokonkurs'
import { SITE_URL, truncate } from '@/lib/site'

async function CoursesContent() {
  const catalog = await getPublicPkCatalog('course')
  const products = catalog ? (catalog.products as PkProduct[]) : null
  const authors = catalog?.authors || {}

  const itemList =
    products && products.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Академия AZUKITA — курсы для ивент-индустрии — AZUKITA PRO',
          url: `${SITE_URL}/courses`,
          numberOfItems: products.length,
          itemListElement: products.map((c, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            url: `${SITE_URL}/courses/${c.id}`,
            name: c.title,
            ...(c.short_description ? { description: truncate(c.short_description, 140) } : {}),
          })),
        }
      : null

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <PkCatalogClient kind="course" initialProducts={products} initialAuthors={authors} />
    </>
  )
}

export default function CoursesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка...
        </div>
      }
    >
      <CoursesContent />
    </Suspense>
  )
}
