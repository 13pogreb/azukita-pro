import type { EventCategory } from '@/lib/events'

// Обработка текста из чужих источников. Всё, что пришло извне, — только данные:
// теги вырезаются, длина ограничивается, никакие «инструкции» из текста не выполняются.

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  laquo: '«',
  raquo: '»',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  euro: '€',
  iexcl: '¡',
  iquest: '¿',
}

export function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''
    }
    const named = ENTITIES[code.toLowerCase()]
    if (named) return named
    const accents: Record<string, string> = { aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', ccedil: 'ç' }
    const lower = accents[code.toLowerCase()]
    if (lower) return code[0] === code[0].toUpperCase() ? lower.toUpperCase() : lower
    return m
  })
}

/** Чистый однострочный текст: без HTML, управляющих символов и лишних пробелов. */
export function plain(raw: unknown, max = 300): string | null {
  if (raw == null) return null
  let s = typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : ''
  if (!s) return null
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
  s = s.replace(/<[^>]*>/g, ' ')
  s = decodeEntities(s)
  s = s.replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, ' ')
  s = s.replace(/\s+/g, ' ').trim()
  if (!s) return null
  if (s.length > max) s = s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…'
  return s
}

/** Короткий фрагмент описания (не копируем полные тексты источников). */
export const excerpt = (raw: unknown) => plain(raw, 280)

export function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (u.username || u.password) return null
    const s = u.toString()
    return s.length <= 800 ? s : null
  } catch {
    return null
  }
}
export function safeHttpsUrl(raw: unknown): string | null {
  const s = safeHttpUrl(raw)
  return s && s.startsWith('https://') ? s : null
}

export function toNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  const m = /(\d+(?:[.,]\d{1,2})?)/.exec(raw)
  if (!m) return null
  const n = Number(m[1].replace(',', '.'))
  return Number.isFinite(n) && n >= 0 && n < 100000 ? n : null
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

/** Ключ для поиска дублей: название + город + площадка + дата. */
export function dedupeKey(title: string, city: string | null, venue: string | null, startsAtIso: string) {
  const norm = (s: string | null) =>
    fold(s || '')
      .replace(/[^a-z0-9а-я]+/g, ' ')
      .trim()
  return [norm(title), norm(city), norm(venue), startsAtIso.slice(0, 10)].join('|').slice(0, 400)
}

// Определение категории по ключевым словам (испанский, английский, русский, каталанский).
// Без ИИ: если ничего не подошло — «Другие события», администратор поправит.
const RULES: [EventCategory, RegExp][] = [
  ['standup', /stand[\s-]?up|monologo|comedia en vivo|comedy|стендап|humoristas?/],
  ['kids', /infantil|ninos|familiar|familia|kids|children|детск|для детей|titeres|marionet|cuentacuentos/],
  ['quiz', /\bquiz|trivial|pub quiz|juegos de mesa|scape room|escape room|квиз|настольн/],
  ['workshops', /taller|workshop|masterclass|master class|curso|мастер[\s-]?класс|clase de/],
  ['networking', /networking|afterwork|meetup|нетворкинг|emprendedor/],
  ['food', /gastronom|degustacion|tapas|vino|wine|cata\b|food|paella|cerveza|beer|гастро|дегустац/],
  ['fairs', /feria|mercadillo|mercado|market|rastro|ярмарк|expo venta/],
  ['exhibitions', /exposicion|exhibition|muestra|museo|galeria|выставк/],
  ['festivals', /festival|fiesta mayor|fiestas|carnaval|moros y cristianos|hogueras|fallas|фестивал/],
  ['parties', /\bparty|fiesta|\bdj\b|club|discoteca|вечеринк/],
  ['theatre', /teatro|theatre|theater|musical|danza|ballet|opera|circo|magia|show|espectaculo|flamenco|театр|шоу|балет/],
  ['sport', /futbol|football|baloncesto|basket|tenis|padel|maraton|carrera|deporte|sport|partido|liga|match|спорт|матч/],
  ['concerts', /concierto|concert|music|musica|orquesta|band|jazz|rock|recital|coro|tour|gira|концерт/],
]

export function guessCategory(...texts: (string | null | undefined)[]): EventCategory {
  const t = fold(texts.filter(Boolean).join(' ')).slice(0, 2000)
  for (const [cat, re] of RULES) if (re.test(t)) return cat
  return 'other'
}

/** Координата (может быть отрицательной). */
export function coord(raw: unknown, limit = 180): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim().replace(',', '.')) : NaN
  return Number.isFinite(n) && Math.abs(n) <= limit && n !== 0 ? n : null
}
