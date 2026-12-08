'use cache'

// Публичные данные для страниц, которые должен видеть Google: только одобренные
// и активные анкеты и только безопасные поля. Телефон и другие контакты сюда
// намеренно не выбираются. Результат кешируется на несколько минут.

import { createClient } from '@supabase/supabase-js'
import { cacheLife } from 'next/cache'
import type { Geography } from '@/lib/geography'
import { fetchMemberships, sortByStatus, type MembershipMap } from '@/lib/membership'

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

const PROFILE_COLUMNS =
  'id, full_name, category, price, description, avatar_url, portfolio_images, is_top, is_verified, work_country, work_province, work_cities, nationwide'
const CARD_COLUMNS = 'id, full_name, category, price, description, avatar_url, is_top, is_verified, is_active, work_country, work_province, work_cities, nationwide'

export interface PublicProfile extends Geography {
  id: string
  full_name: string | null
  category: string | null
  price: string | null
  description: string | null
  avatar_url: string | null
  portfolio_images: string[] | null
  is_top: boolean | null
  is_verified: boolean | null
}

export interface PublicCard extends Omit<PublicProfile, 'portfolio_images'> {
  is_active: boolean | null
}

export interface PublicService {
  id: string
  specialist_id: string
  title: string
  category: string
  city: string | null
  price_label: string | null
  description: string | null
  is_active: boolean
}

export interface PublicReview {
  id: string
  author_name: string
  rating: number
  comment: string | null
  created_at: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function hasRealName(name: string | null): boolean {
  return !!name && name.trim() !== '' && name !== 'Без имени'
}

/** Каталог для главной. null — если загрузить не удалось (тогда страница загрузит его сама). */
export async function getPublicSpecialists(): Promise<PublicCard[] | null> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase) return null
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(CARD_COLUMNS)
      .eq('is_active', true)
      .eq('role', 'specialist')
      .eq('moderation_status', 'approved')
      .order('created_at', { ascending: false })
    if (error || !data) return null
    const list = (data as PublicCard[]).filter((p) => hasRealName(p.full_name))
    // PRO и Топ — первыми (статусы в отдельной таблице memberships)
    return sortByStatus(list, await fetchMemberships(supabase))
  } catch {
    return null
  }
}

/** Статусы Топ и PRO для плашек в каталоге. Пусто, если SQL ещё не запущен. */
export async function getPublicMemberships(): Promise<MembershipMap> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase) return {}
  return fetchMemberships(supabase)
}

/** Опубликованные анкеты для карты сайта. */
export async function getSitemapSpecialists(): Promise<{ id: string; moderated_at: string | null }[]> {
  cacheLife('hours')
  const supabase = client()
  if (!supabase) return []
  try {
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, moderated_at')
      .eq('is_active', true)
      .eq('role', 'specialist')
      .eq('moderation_status', 'approved')
    return (data || [])
      .filter((p) => hasRealName(p.full_name))
      .map((p) => ({ id: p.id, moderated_at: p.moderated_at }))
  } catch {
    return []
  }
}

/** Анкета специалиста с пакетами и отзывами. null — если анкета не опубликована. */
export async function getPublicSpecialist(id: string): Promise<{
  specialist: PublicProfile
  services: PublicService[]
  reviews: PublicReview[]
} | null> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase || !UUID_RE.test(id)) return null
  try {
    const { data: specialist, error } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', id)
      .eq('is_active', true)
      .eq('role', 'specialist')
      .eq('moderation_status', 'approved')
      .maybeSingle()
    if (error || !specialist || !hasRealName(specialist.full_name)) return null

    const [{ data: services }, { data: reviews }] = await Promise.all([
      supabase
        .from('services')
        .select('id, specialist_id, title, category, city, price_label, description, is_active')
        .eq('specialist_id', id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('reviews')
        .select('id, author_name, rating, comment, created_at')
        .eq('specialist_id', id)
        .order('created_at', { ascending: false }),
    ])

    return {
      specialist: specialist as PublicProfile,
      services: (services || []) as PublicService[],
      reviews: (reviews || []) as PublicReview[],
    }
  } catch {
    return null
  }
}

/** Активные товары ПроКонкурса для карты сайта и заголовков. */
export async function getPublicPkProducts(): Promise<{ id: string; created_at: string; kind?: string }[]> {
  cacheLife('hours')
  const supabase = client()
  if (!supabase) return []
  try {
    // select('*'), чтобы карта сайта работала и до запуска supabase/courses.sql (тогда поля kind ещё нет)
    const { data } = await supabase.from('pk_products').select('*').eq('is_active', true)
    return (data || []).map((p: { id: string; created_at: string; kind?: string }) => ({
      id: p.id,
      created_at: p.created_at,
      kind: p.kind,
    }))
  } catch {
    return []
  }
}

export async function getPublicPkProduct(id: string): Promise<{
  id: string
  title: string
  short_description: string | null
  preview_image_url: string | null
} | null> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase || !UUID_RE.test(id)) return null
  try {
    const { data } = await supabase
      .from('pk_products')
      .select('id, title, short_description, preview_image_url')
      .eq('id', id)
      .eq('is_active', true)
      .maybeSingle()
    return data
  } catch {
    return null
  }
}
