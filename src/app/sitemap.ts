import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'
import { getPublicPkProducts, getSitemapSpecialists } from '@/lib/server/publicData'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [specialists, products] = await Promise.all([getSitemapSpecialists(), getPublicPkProducts()])

  return [
    { url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/prokonkurs`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/courses`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/tenders`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/planner`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/rules`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/pro`, changeFrequency: 'monthly', priority: 0.5 },
    ...specialists.map((s) => ({
      url: `${SITE_URL}/specialist/${s.id}`,
      lastModified: s.moderated_at ? new Date(s.moderated_at) : undefined,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    ...products.map((p) => ({
      url: `${SITE_URL}/${p.kind === 'course' ? 'courses' : 'prokonkurs'}/${p.id}`,
      lastModified: new Date(p.created_at),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
  ]
}
