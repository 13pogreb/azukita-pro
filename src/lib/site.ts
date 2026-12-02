// Адрес сайта для карты сайта, канонических ссылок и превью в мессенджерах.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://azukita.pro').replace(/\/$/, '')
export const SITE_NAME = 'AZUKITA PRO'

export function truncate(text: string | null | undefined, max = 160): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return clean.slice(0, max - 1).replace(/\s+\S*$/, '') + '…'
}
