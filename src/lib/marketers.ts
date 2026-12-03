// Раздел «Продвижение»: блогеры, таргетологи, SMM, агентства трафика (см. supabase/marketers.sql).
// Их видят только специалисты в кабинете, клиенты и гости — никогда.

export type MarketerKind = 'blogger' | 'targeting' | 'smm' | 'agency' | 'content' | 'other'

export const MARKETER_KINDS: { id: MarketerKind; label: string; icon: string; hint: string }[] = [
  { id: 'blogger', label: 'Блогер', icon: '📸', hint: 'Реклама у себя в Instagram или TikTok: сторис, рилс, обзоры' },
  { id: 'targeting', label: 'Таргетолог', icon: '🎯', hint: 'Настройка рекламы в Instagram, Facebook, TikTok' },
  { id: 'smm', label: 'SMM-специалист', icon: '📱', hint: 'Ведение соцсетей: посты, сторис, контент-план' },
  { id: 'agency', label: 'Агентство трафика', icon: '🚀', hint: 'Комплексное продвижение и поток заявок' },
  { id: 'content', label: 'Контент-мейкер', icon: '🎬', hint: 'Съёмка рилс и контента для соцсетей' },
  { id: 'other', label: 'Другое', icon: '✨', hint: 'Другие услуги продвижения' },
]

export const kindInfo = (k: string | null | undefined) =>
  MARKETER_KINDS.find((x) => x.id === k) || MARKETER_KINDS[MARKETER_KINDS.length - 1]

// Только у блогеров важны подписчики и скриншот статистики, у остальных — кейсы
export const isBloggerKind = (k: string | null | undefined) => k === 'blogger'

export const MARKETER_TOPICS = ['Свадьбы', 'Праздники', 'Еда и рестораны', 'Лайфстайл', 'Семья и дети', 'Красота', 'Путешествия', 'Бизнес']

// Подсказки для пакетов в зависимости от вида
export const PACKAGE_PRESETS: Record<MarketerKind, string[]> = {
  blogger: ['3 сторис с отметкой', 'Рилс', 'Пост в ленте', 'Обзор заведения'],
  targeting: ['Настройка таргета', 'Ведение рекламы, месяц', 'Аудит рекламного кабинета'],
  smm: ['Ведение Instagram, месяц', 'Контент-план', 'Оформление профиля'],
  agency: ['Поток заявок, месяц', 'Стратегия продвижения', 'Запуск рекламы под ключ'],
  content: ['Съёмка 3 рилс', 'Фото для соцсетей', 'Монтаж видео'],
  other: [],
}

export interface MarketerProfile {
  id: string
  kind: MarketerKind
  display_name: string | null
  city: string | null
  bio: string | null
  avatar_url: string | null
  instagram_url: string | null
  tiktok_url: string | null
  website_url: string | null
  topics: string[] | null
  followers: number | null
  stats_image_url: string | null
  portfolio_images: string[] | null
  moderation_status: 'draft' | 'pending' | 'approved' | 'rejected'
  moderation_note: string | null
  moderated_at?: string | null
  created_at?: string
  updated_at?: string
}

export interface MarketerPackage {
  id: string
  marketer_id: string
  title: string
  price: number | string
  description: string | null
  is_active: boolean
  created_at?: string
}

// 12500 → «12,5 тыс.», 1200000 → «1,2 млн»
export function formatFollowers(n: number | null | undefined): string {
  if (!n || n <= 0) return '—'
  const fmt = (v: number) => v.toFixed(1).replace(/\.0$/, '').replace('.', ',')
  if (n >= 1_000_000) return `${fmt(n / 1_000_000)} млн`
  if (n >= 1_000) return `${fmt(n / 1_000)} тыс.`
  return String(n)
}

export function formatEuro(v: number | string | null | undefined): string {
  const n = Number(v)
  if (v === null || v === undefined || v === '' || !Number.isFinite(n)) return ''
  return `${n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} €`
}

// Принимает @ник или ссылку, возвращает безопасную ссылку https:// (или null)
export function socialHref(value: string | null | undefined, network: 'instagram' | 'tiktok' | 'web'): string | null {
  const v = (value || '').trim()
  if (!v) return null
  if (network === 'web') {
    const url = /^https?:\/\//i.test(v) ? v : `https://${v}`
    try {
      const u = new URL(url)
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null
    } catch {
      return null
    }
  }
  const m = v.match(/(?:instagram\.com|tiktok\.com)\/@?([a-z0-9._]+)/i)
  const nick = m ? m[1] : v.replace(/^@/, '')
  if (!/^[a-z0-9._]{1,40}$/i.test(nick)) return null
  return network === 'instagram' ? `https://instagram.com/${nick}` : `https://www.tiktok.com/@${nick}`
}

export function socialNick(value: string | null | undefined): string {
  const v = (value || '').trim()
  if (!v) return ''
  const m = v.match(/(?:instagram\.com|tiktok\.com)\/@?([a-z0-9._]+)/i)
  return '@' + (m ? m[1] : v.replace(/^@/, ''))
}

export const MARKETER_STATUS_LABEL: Record<string, string> = {
  draft: 'Анкета не заполнена',
  pending: 'На проверке',
  approved: 'Одобрена',
  rejected: 'Отклонена',
}
