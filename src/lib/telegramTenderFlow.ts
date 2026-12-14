// Pure helpers: no Telegram or DB dependencies.
export const CREATE_TENDER = '⚡ Создать тендер'
export const CANCEL_TENDER = '❌ Отменить создание'
export const NEXT_TENDER = '➡️ Далее'
export const PUBLISH_TENDER = '✅ Опубликовать'
export const canCreateTender = (role: string) => role === 'client' || role === 'restaurant'

export function categoriesFromProfiles(profiles: { category: string | null }[]) {
  return [...new Set(profiles.flatMap(p => (p.category || '').split(',').map(c => c.trim()).filter(Boolean)))].sort((a,b) => a.localeCompare(b,'ru'))
}

export function parseTenderDate(value: string, today: string) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value)
  if (!match) return null
  const iso = match[3] + '-' + match[2] + '-' + match[1]
  const date = new Date(iso + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== iso || iso < today) return null
  const limit = new Date(today + 'T00:00:00Z')
  limit.setUTCFullYear(limit.getUTCFullYear() + 2)
  return iso <= limit.toISOString().slice(0,10) ? iso : null
}

export function parseTenderBudget(value: string) {
  const cleaned = value.trim().replace(',', '.')
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(cleaned)) return null
  const n = Number(cleaned)
  return n >= 100 && n <= 1000000 ? n : null
}

export function cityMatches(city: string, workCities: string[] | null, location: string | null) {
  const norm = (v: string) => v.trim().toLowerCase()
  return workCities?.length ? workCities.some(c => norm(c) === norm(city)) : norm(location || '') === norm(city)
}

export function tenderNotification(kind: 'new_tender'|'new_bid', tender: { category:string; location:string; event_date:string; budget:number }, siteUrl:string, id:string) {
  const summary = tender.category + ' · ' + tender.location + ' · ' + tender.event_date.split('-').reverse().join('.')
  return {
    text: kind === 'new_tender'
      ? '⚡ Новый тендер AZUKITA PRO!\n\n' + summary + '\nБюджет: ' + tender.budget + ' €\n\nПредложите свою цену на сайте.'
      : '📨 На ваш тендер поступил новый анонимный отклик!\n\n' + summary + '\n\nОткройте тендер, чтобы посмотреть предложение.',
    reply_markup: { inline_keyboard: [[{ text: kind === 'new_tender' ? 'Откликнуться' : 'Открыть тендер', url: siteUrl + '/tenders/' + id }]] },
  }
}

export function tenderDigestNotification(count: number, tender: {category:string;location:string;event_date:string;budget:number}, siteUrl:string, id:string) {
  const last = count % 10, lastTwo = count % 100
  const noun = lastTwo >= 11 && lastTwo <= 14 ? 'откликов' : last === 1 ? 'отклик' : last >= 2 && last <= 4 ? 'отклика' : 'откликов'
  const summary = tender.category + ' · ' + tender.location + ' · ' + tender.event_date.split('-').reverse().join('.')
  return {
    text: '📨 На ваш тендер ' + (last === 1 && lastTwo !== 11 ? 'поступил' : 'поступили') + ' ещё ' + count + ' ' + noun + '!\n\n' + summary + '\n\nВсе предложения анонимны. Откройте тендер, чтобы сравнить их.',
    reply_markup: { inline_keyboard: [[{ text: 'Открыть тендер', url: siteUrl + '/tenders/' + id }]] },
  }
}
