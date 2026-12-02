// Общие типы и справочники раздела «Рестораны»

export interface Restaurant {
  id: string
  slug: string
  name: string
  owner_id: string | null
  cuisine: string | null
  city: string | null
  address: string | null
  hours: string | null
  description: string | null
  phone: string | null
  instagram: string | null
  website: string | null
  google_maps_url: string | null
  google_review_url: string | null
  cover_url: string | null
  photos: string[]
  price_level: number | null
  table_count: number
  is_published: boolean
  is_featured: boolean
  created_at: string
}

export interface MenuSection {
  id: string
  restaurant_id: string
  name: string
  sort_order: number
}

export interface MenuItem {
  id: string
  restaurant_id: string
  section_id: string | null
  name: string
  description: string | null
  price: number | null
  photo_url: string | null
  tags: string[]
  allergens: string[]
  is_sold_out: boolean
  is_dish_of_day: boolean
  is_active: boolean
  sort_order: number
}

export interface RestaurantReview {
  id: string
  restaurant_id: string
  user_id: string
  author_name: string
  rating: number
  comment: string | null
  created_at: string
}

export interface RestaurantEvent {
  id: string
  restaurant_id: string
  title: string
  description: string | null
  starts_at: string
  image_url: string | null
  specialist_ids: string[]
  is_active: boolean
}

export interface BanquetRequest {
  id: string
  restaurant_id: string
  user_id: string
  client_name: string
  client_phone: string
  event_date: string
  guests: number
  occasion: string | null
  budget: string | null
  needs: string[]
  message: string | null
  status: 'new' | 'in_progress' | 'done' | 'cancelled'
  created_at: string
}

export interface Rating {
  avg_rating: number
  reviews_count: number
}

export const RESTAURANT_COLUMNS =
  'id, slug, name, owner_id, cuisine, city, address, hours, description, phone, instagram, website, google_maps_url, google_review_url, cover_url, photos, price_level, table_count, is_published, is_featured, created_at'

// Значки блюд
export const DISH_TAGS: { id: string; icon: string; label: string }[] = [
  { id: 'vegan', icon: '🌱', label: 'Веган' },
  { id: 'vegetarian', icon: '🥕', label: 'Вегетарианское' },
  { id: 'gluten_free', icon: '🌾', label: 'Без глютена' },
  { id: 'spicy', icon: '🌶️', label: 'Острое' },
  { id: 'chef', icon: '👨‍🍳', label: 'Рекомендует шеф' },
  { id: 'new', icon: '✨', label: 'Новинка' },
]

// 14 аллергенов, которые в Испании обязательно указывать в меню
export const ALLERGENS: { id: string; icon: string; label: string }[] = [
  { id: 'gluten', icon: '🌾', label: 'Глютен' },
  { id: 'crustaceans', icon: '🦐', label: 'Ракообразные' },
  { id: 'eggs', icon: '🥚', label: 'Яйца' },
  { id: 'fish', icon: '🐟', label: 'Рыба' },
  { id: 'peanuts', icon: '🥜', label: 'Арахис' },
  { id: 'soy', icon: '🫘', label: 'Соя' },
  { id: 'milk', icon: '🥛', label: 'Молоко' },
  { id: 'nuts', icon: '🌰', label: 'Орехи' },
  { id: 'celery', icon: '🥬', label: 'Сельдерей' },
  { id: 'mustard', icon: '🟡', label: 'Горчица' },
  { id: 'sesame', icon: '⚪', label: 'Кунжут' },
  { id: 'sulphites', icon: '🍷', label: 'Сульфиты' },
  { id: 'lupin', icon: '🌼', label: 'Люпин' },
  { id: 'molluscs', icon: '🦪', label: 'Моллюски' },
]

// Какие специалисты могут понадобиться на банкет
export const BANQUET_NEEDS = ['Ведущий', 'DJ', 'Фотограф', 'Видеограф', 'Декор', 'Музыканты', 'Шоу-программа', 'Торт']

export const BANQUET_STATUS: Record<string, { label: string; cls: string }> = {
  new: { label: 'Новая', cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30' },
  in_progress: { label: 'В работе', cls: 'bg-sky-500/10 text-sky-300 border-sky-500/30' },
  done: { label: 'Состоялся', cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' },
  cancelled: { label: 'Отменена', cls: 'bg-zinc-800 text-zinc-500 border-zinc-700' },
}

export function formatEuro(price: number | null | undefined): string {
  if (price === null || price === undefined) return ''
  const n = Number(price)
  return (Number.isInteger(n) ? n.toString() : n.toFixed(2).replace('.', ',')) + ' €'
}

export function priceLevel(level: number | null | undefined): string {
  return level ? '€'.repeat(level) : ''
}

export function formatEventDate(iso: string): string {
  return new Date(iso).toLocaleString('ru-RU', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  })
}

// «Ресторан Мар Азул» → «restoran-mar-azul»
const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ñ: 'n', ç: 'c',
}
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .split('')
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join('')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '')
}

export function instagramUrl(value: string | null | undefined): string | null {
  const v = (value || '').trim()
  if (!v) return null
  if (/^https?:\/\//i.test(v)) return v
  return `https://instagram.com/${v.replace(/^@/, '')}`
}

export function safeUrl(value: string | null | undefined): string | null {
  const v = (value || '').trim()
  if (!v) return null
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

// Понятный текст ошибки, когда таблиц ещё нет (SQL не выполнен)
export function restaurantError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return ''
  const msg = error.message || ''
  if (error.code === '42P01' || /does not exist|schema cache/i.test(msg)) {
    return 'Раздел ресторанов ещё не подключён в базе. Нужно выполнить supabase/restaurants.sql в Supabase.'
  }
  if (/row-level security/i.test(msg)) return 'Нет прав на это действие.'
  return msg
}
