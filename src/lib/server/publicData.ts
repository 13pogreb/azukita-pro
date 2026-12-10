'use cache'

// Публичные данные для страниц, которые должен видеть Google: только одобренные
// и активные анкеты и только безопасные поля. Телефон и другие контакты сюда
// намеренно не выбираются. Результат кешируется на несколько минут.

import { createClient } from '@supabase/supabase-js'
import { cacheLife } from 'next/cache'
import type { Geography } from '@/lib/geography'
import { fetchMemberships, isPro, isTop, sortByStatus, type MembershipMap } from '@/lib/membership'
import { formatPublicCategories, getAzukitaProfileId, isAzukitaProfile, parseCategories, stripHiddenCategories } from '@/lib/categories'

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
  request_id?: string | null
  author_name: string
  rating: number
  comment: string | null
  created_at: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function hasRealName(name: string | null): boolean {
  return !!name && name.trim() !== '' && name !== 'Без имени'
}

function visibleInCatalog(p: { id: string; full_name: string | null; category: string | null }): boolean {
  if (!hasRealName(p.full_name)) return false
  // Скрываем сторонних «Организаторов»; анкету AZUKITA показываем только если у неё есть и другие категории, иначе она закреплена в #turnkey
  return stripHiddenCategories(p.category).length > 0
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
    const list = (data as PublicCard[])
      .filter((p) => visibleInCatalog(p))
      .map((p) => ({
        ...p,
        category: formatPublicCategories(p.category) || p.category,
      }))
    // PRO и Топ — первыми (статусы в отдельной таблице memberships)
    return sortByStatus(list, await fetchMemberships(supabase))
  } catch {
    return null
  }
}

/** Анкета агентства AZUKITA (по точному id из переменной окружения) для блока «Организуйте всё за меня». */
export async function getPublicAzukitaProfile(): Promise<PublicCard | null> {
  cacheLife('minutes')
  const supabase = client()
  const azukitaId = getAzukitaProfileId()
  if (!supabase || !azukitaId) return null
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(CARD_COLUMNS)
      .eq('id', azukitaId)
      .eq('is_active', true)
      .eq('role', 'specialist')
      .eq('moderation_status', 'approved')
      .maybeSingle()
    if (error || !data || !hasRealName((data as PublicCard).full_name)) return null
    return data as PublicCard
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
      .select('id, full_name, category, moderated_at')
      .eq('is_active', true)
      .eq('role', 'specialist')
      .eq('moderation_status', 'approved')
    return (data || [])
      .filter((p) => hasRealName(p.full_name) && (isAzukitaProfile(p.id) || stripHiddenCategories(p.category).length > 0))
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
    const isOwnAgency = isAzukitaProfile(id)
    if (!isOwnAgency && stripHiddenCategories(specialist.category).length === 0) return null

    const cleanProfile: PublicProfile = {
      ...(specialist as PublicProfile),
      category: isOwnAgency
        ? (formatPublicCategories(specialist.category) || 'Организация под ключ')
        : formatPublicCategories(specialist.category),
    }

    const [{ data: services }, { data: reviews }] = await Promise.all([
      supabase
        .from('services')
        .select('id, specialist_id, title, category, city, price_label, description, is_active')
        .eq('specialist_id', id)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('reviews')
        .select('id, request_id, author_name, rating, comment, created_at')
        .eq('specialist_id', id)
        .order('created_at', { ascending: false }),
    ])

    return {
      specialist: cleanProfile,
      services: (services || []) as PublicService[],
      reviews: (reviews || []) as PublicReview[],
    }
  } catch {
    return null
  }
}

export interface PublicPkProduct {
  id: string
  seller_id: string
  kind?: string
  city?: string | null
  title: string
  category: string
  format: string
  price: number
  currency: string
  short_description: string | null
  description: string | null
  preview_image_url: string | null
  is_active: boolean
  created_at: string
  // Поля для Google Merchant Center (supabase/digital-merchant.sql)
  brand?: string | null
  google_product_category?: string | null
  system_requirements?: string | null
  gallery_urls?: string[] | null
}

/** Кэшбэк (программа лояльности) специалистов: id -> процент. */
export async function getPublicCashback(): Promise<Record<string, number>> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase) return {}
  try {
    const { data } = await supabase.from('loyalty_programs').select('specialist_id, percent').eq('enabled', true)
    const map: Record<string, number> = {}
    ;(data || []).forEach((p: { specialist_id: string; percent: number }) => {
      map[p.specialist_id] = p.percent
    })
    return map
  } catch {
    return {}
  }
}

/** Активные товары ПроКонкурса или курсов для SSR-каталога. */
export async function getPublicPkCatalog(kind: 'konkurs' | 'course'): Promise<{
  products: PublicPkProduct[]
  authors: Record<string, string>
} | null> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase) return null
  try {
    let q = supabase.from('pk_products').select('*').eq('kind', kind).eq('is_active', true)
    if (kind === 'course') q = q.gte('price', 0.01)
    const { data, error } = await q.order('created_at', { ascending: false })
    if (error || !data) return null
    const products = data as PublicPkProduct[]
    const ids = [...new Set(products.map((p) => p.seller_id))]
    const authors: Record<string, string> = {}
    if (ids.length) {
      const { data: profs } = await supabase.from('profiles').select('id, full_name').in('id', ids)
      ;(profs || []).forEach((p: { id: string; full_name: string | null }) => {
        authors[p.id] = p.full_name || ''
      })
    }
    return { products, authors }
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

export async function getPublicPkProduct(
  id: string,
  expectedKind?: 'konkurs' | 'course'
): Promise<(PublicPkProduct & { seller_name: string }) | null> {
  cacheLife('minutes')
  const supabase = client()
  if (!supabase || !UUID_RE.test(id)) return null
  try {
    const { data } = await supabase
      .from('pk_products')
      .select('*')
      .eq('id', id)
      .eq('is_active', true)
      .maybeSingle()
    if (!data) return null
    const row = data as PublicPkProduct
    const actualKind = row.kind === 'course' ? 'course' : 'konkurs'
    if (expectedKind && actualKind !== expectedKind) return null
    const { data: prof } = await supabase.from('profiles').select('full_name').eq('id', row.seller_id).maybeSingle()
    return {
      ...row,
      seller_name: (prof as { full_name?: string | null } | null)?.full_name || '',
    }
  } catch {
    return null
  }
}

export interface CategorySpecialistFlags {
  isPro: boolean
  isTop: boolean
}

/** Специалисты выбранной категории с предвычисленными статусами PRO/Top и кэшбэком. */
export async function getPublicCategorySpecialists(categoryValue: string): Promise<{
  specialists: PublicCard[]
  cashback: Record<string, number>
  flags: Record<string, CategorySpecialistFlags>
}> {
  cacheLife('minutes')
  const [all, memberships, cashback] = await Promise.all([
    getPublicSpecialists(),
    getPublicMemberships(),
    getPublicCashback(),
  ])
  const filtered = (all || []).filter((s) => parseCategories(s.category).includes(categoryValue))
  const flags: Record<string, CategorySpecialistFlags> = {}
  filtered.forEach((s) => {
    const m = memberships[s.id]
    flags[s.id] = { isPro: isPro(m), isTop: isTop(m) }
  })
  return { specialists: filtered, cashback, flags }
}


