import type { EventCategory } from '@/lib/events'
import { classifyEvent } from '@/lib/eventEditorial'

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

// Compatibility wrapper: use the same editorial classifier everywhere.
export function guessCategory(...texts: (string | null | undefined)[]): EventCategory {
  const [title, ...context] = texts
  return classifyEvent(title || '', context.filter(Boolean).join(' ')).category
}

/** Координата (может быть отрицательной). */
export function coord(raw: unknown, limit = 180): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim().replace(',', '.')) : NaN
  return Number.isFinite(n) && Math.abs(n) <= limit && n !== 0 ? n : null
}

