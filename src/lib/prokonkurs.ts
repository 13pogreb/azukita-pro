// Общие типы и справочники для ProKonkurs — рынка конкурсов и сценариев.

export const PK_CATEGORIES = ['Конкурс', 'Сценарий', 'Интерактив', 'Квиз', 'Игра', 'Шоу-программа', 'Другое']
export const PK_FORMATS = ['Офлайн', 'Онлайн', 'Детский', 'Свадьба', 'Корпоратив', 'Любой']

export const PK_COMMISSION = 0.1 // 10% платформе

// Раздел «Курсы для специалистов» использует те же таблицы и ту же схему покупки, что и ProKonkurs.
// kind = 'konkurs' — конкурс ProKonkurs, kind = 'course' — курс.
export type PkKind = 'konkurs' | 'course'

export const COURSE_FORMATS = ['Онлайн', 'Офлайн']
export const COURSE_DIRECTIONS = [
  'Ведущий',
  'DJ',
  'Танцы',
  'Музыка и вокал',
  'Кальян',
  'Кейтеринг и бар',
  'Фото и видео',
  'Декор и флористика',
  'Организация событий',
  'Другое',
]

// Адреса разделов: курсы открываются в /courses, цифровые товары в /digital (старый адрес /prokonkurs перенаправляется)
export function sectionBase(kind: PkKind | null | undefined) {
  return kind === 'course' ? '/courses' : '/digital'
}
export function productHref(kind: PkKind | null | undefined, id: string) {
  return `${sectionBase(kind)}/${id}`
}
export function orderHref(kind: PkKind | null | undefined, id: string) {
  return `${sectionBase(kind)}/order/${id}`
}

export type PkStatus = 'pending_payment' | 'payment_sent' | 'paid' | 'cancelled'

export const PK_STATUS_LABEL: Record<PkStatus, string> = {
  pending_payment: 'Ждёт оплаты',
  payment_sent: 'Покупатель оплатил, ждёт подтверждения',
  paid: 'Оплачен, доступ открыт',
  cancelled: 'Отменён',
}

export const PK_STATUS_STYLE: Record<PkStatus, string> = {
  pending_payment: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  payment_sent: 'text-sky-300 bg-sky-500/10 border-sky-500/30',
  paid: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  cancelled: 'text-zinc-400 bg-zinc-800 border-zinc-700',
}

export interface PkProduct {
  id: string
  seller_id: string
  kind?: PkKind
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

export interface PkOrder {
  id: string
  product_id: string
  buyer_id: string
  seller_id: string
  product_kind?: PkKind
  product_title: string
  price: number
  currency: string
  status: PkStatus
  created_at: string
  payment_sent_at: string | null
  paid_at: string | null
  cancelled_at: string | null
  commission_percent: number
  commission_paid: boolean
  commission_paid_at: string | null
  admin_note: string | null
}

export interface PkMessage {
  id: string
  order_id: string
  sender_id: string | null
  body: string
  is_system: boolean
  created_at: string
}

export type PkEvent = 'new_order' | 'payment_sent' | 'paid' | 'cancelled' | 'message'

export function formatPrice(price: number, currency = 'EUR') {
  const sym = currency === 'EUR' ? '€' : currency
  return `${Number(price).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${sym}`
}

// Уведомление второй стороны в Telegram (без текста сообщений)
export function notifyPk(orderId: string, event: PkEvent) {
  fetch('/api/telegram/notify-prokonkurs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId, event }),
    keepalive: true,
  }).catch(() => {})
}

// Понятный текст ошибки из базы
export function pkError(e: { message?: string } | null | undefined) {
  const m = e?.message || 'Неизвестная ошибка'
  if (m.includes('does not exist') || m.includes('schema cache'))
    return 'Раздел ещё не включён: нужно выполнить скрипты supabase/prokonkurs.sql и supabase/courses.sql в Supabase.'
  return m
}
