'use cache'

// Публичные данные ресторанов для страниц, которые должен видеть Google.
// Кешируются на несколько минут; свежие данные (например, «закончилось») страница догружает сама.

import { createClient } from '@supabase/supabase-js'
import { cacheLife } from 'next/cache'
import {
  RESTAURANT_COLUMNS,
  type MenuItem,
  type MenuSection,
  type Rating,
  type Restaurant,
  type RestaurantEvent,
  type RestaurantReview,
} from '@/lib/restaurants'

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export interface RestaurantCard extends Restaurant {
  rating: Rating | null
}

export interface PublicRestaurantData {
  restaurant: Restaurant
  sections: MenuSection[]
  items: MenuItem[]
  reviews: RestaurantReview[]
  events: RestaurantEvent[]
  specialists: { id: string; full_name: string | null; category: string | null }[]
}

export interface EventWithPlace extends RestaurantEvent {
  restaurant: { slug: string; name: string; city: string | null }
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/

/** Все опубликованные рестораны с рейтингом. null — если загрузить не удалось. */
export async function getPublicRestaurants(): Promise<RestaurantCard[] | null> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase) return null
  try {
    const [{ data, error }, { data: ratings }] = await Promise.all([
      supabase.from('restaurants').select(RESTAURANT_COLUMNS).eq('is_published', true),
      supabase.from('restaurant_ratings').select('restaurant_id, avg_rating, reviews_count'),
    ])
    if (error || !data) return null
    const map = new Map<string, Rating>()
    ;(ratings || []).forEach((r: { restaurant_id: string; avg_rating: number; reviews_count: number }) =>
      map.set(r.restaurant_id, { avg_rating: Number(r.avg_rating), reviews_count: r.reviews_count })
    )
    return (data as unknown as Restaurant[]).map((r) => ({ ...r, rating: map.get(r.id) || null }))
  } catch {
    return null
  }
}

export async function getPublicRestaurant(slug: string): Promise<PublicRestaurantData | null> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase || !SLUG_RE.test(slug)) return null
  try {
    const { data: restaurant, error } = await supabase
      .from('restaurants')
      .select(RESTAURANT_COLUMNS)
      .eq('slug', slug)
      .eq('is_published', true)
      .maybeSingle()
    if (error || !restaurant) return null
    const r = restaurant as unknown as Restaurant

    const [{ data: sections }, { data: items }, { data: reviews }, { data: events }] = await Promise.all([
      supabase.from('menu_sections').select('*').eq('restaurant_id', r.id).order('sort_order').order('created_at'),
      supabase
        .from('menu_items')
        .select('*')
        .eq('restaurant_id', r.id)
        .eq('is_active', true)
        .order('sort_order')
        .order('created_at'),
      supabase
        .from('restaurant_reviews')
        .select('*')
        .eq('restaurant_id', r.id)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('restaurant_events')
        .select('*')
        .eq('restaurant_id', r.id)
        .eq('is_active', true)
        .gte('starts_at', new Date(Date.now() - 6 * 3600 * 1000).toISOString())
        .order('starts_at')
        .limit(20),
    ])

    const specialistIds = [...new Set((events || []).flatMap((e: RestaurantEvent) => e.specialist_ids || []))]
    let specialists: PublicRestaurantData['specialists'] = []
    if (specialistIds.length) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, full_name, category')
        .in('id', specialistIds)
        .eq('is_active', true)
        .eq('moderation_status', 'approved')
      specialists = profs || []
    }

    return {
      restaurant: r,
      sections: (sections || []) as MenuSection[],
      items: (items || []) as MenuItem[],
      reviews: (reviews || []) as RestaurantReview[],
      events: (events || []) as RestaurantEvent[],
      specialists,
    }
  } catch {
    return null
  }
}

/** Общая афиша Коста-Бланки: ближайшие события всех ресторанов. */
export async function getUpcomingEvents(): Promise<{
  events: EventWithPlace[]
  specialists: { id: string; full_name: string | null; category: string | null }[]
} | null> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase) return null
  try {
    const { data, error } = await supabase
      .from('restaurant_events')
      .select('*, restaurant:restaurants!inner(slug, name, city, is_published)')
      .eq('is_active', true)
      .eq('restaurant.is_published', true)
      .gte('starts_at', new Date(Date.now() - 6 * 3600 * 1000).toISOString())
      .order('starts_at')
      .limit(100)
    if (error || !data) return null
    const events = data as unknown as EventWithPlace[]
    const ids = [...new Set(events.flatMap((e) => e.specialist_ids || []))]
    let specialists: { id: string; full_name: string | null; category: string | null }[] = []
    if (ids.length) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, full_name, category')
        .in('id', ids)
        .eq('is_active', true)
        .eq('moderation_status', 'approved')
      specialists = profs || []
    }
    return { events, specialists }
  } catch {
    return null
  }
}

export async function getSitemapRestaurants(): Promise<{ slug: string }[]> {
  cacheLife('hours')
  const supabase = client()
  if (!supabase) return []
  try {
    const { data } = await supabase.from('restaurants').select('slug').eq('is_published', true)
    return data || []
  } catch {
    return []
  }
}
