import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import JsonLd from '@/components/JsonLd'
import { getPublicAzukitaProfile, getPublicCashback, getPublicMemberships, getPublicSpecialists } from '@/lib/server/publicData'
import { SITE_URL, truncate } from '@/lib/site'
import { HOME_PATH, hreflang } from '@/lib/intl/core'
import { parseCategories } from '@/lib/categories'

export const metadata: Metadata = {
  alternates: { canonical: '/', languages: hreflang(HOME_PATH) },
}

export default async function Home() {
  const [specialists, memberships, cashback, azukitaProfile] = await Promise.all([
    getPublicSpecialists(),
    getPublicMemberships(),
    getPublicCashback(),
    getPublicAzukitaProfile(),
  ])

  const itemList =
    specialists && specialists.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Каталог ивент-специалистов Коста-Бланки — AZUKITA PRO',
          url: SITE_URL,
          numberOfItems: specialists.length,
          itemListElement: specialists.slice(0, 50).map((s, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            url: `${SITE_URL}/specialist/${s.id}`,
            name: s.full_name || 'Специалист',
            ...(s.avatar_url ? { image: s.avatar_url } : {}),
            ...(s.category ? { description: truncate(`${parseCategories(s.category).join(', ')}${s.description ? ` — ${s.description}` : ''}`, 140) } : {}),
          })),
        }
      : null

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <HomeClient
        initialSpecialists={specialists}
        initialMemberships={memberships}
        initialCashback={cashback}
        azukitaProfile={azukitaProfile}
      />
    </>
  )
}
