import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'
import { getPublicPkProducts, getSitemapSpecialists } from '@/lib/server/publicData'
import { getSitemapEvents } from '@/lib/server/events/publicEvents'
import { eventPath } from '@/lib/events'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [specialists, products, events] = await Promise.all([getSitemapSpecialists(), getPublicPkProducts(), getSitemapEvents()])

  return [
    { url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/prokonkurs`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/courses`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${SITE_URL}/tenders`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/events`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE_URL}/planner`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/rules`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE_URL}/pro`, changeFrequency: 'monthly', priority: 0.5 },
    ...specialists.map((s) => ({
      url: `${SITE_URL}/specialist/${s.id}`,
      lastModified: s.moderated_at ? new Date(s.moderated_at) : undefined,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    ...events.map((e) => ({
      url: `${SITE_URL}${eventPath(e.slug)}`,
      lastModified: new Date(e.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
    ...products.map((p) => ({
      url: `${SITE_URL}/${p.kind === 'course' ? 'courses' : 'prokonkurs'}/${p.id}`,
      lastModified: new Date(p.created_at),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    })),
  ]
}
