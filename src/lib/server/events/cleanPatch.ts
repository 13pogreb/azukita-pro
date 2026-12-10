// Проверка и очистка полей карточки мероприятия из админки (афиша и билеты).
import { plain, safeHttpsUrl, safeHttpUrl } from '@/lib/server/events/text'
import { CATEGORY_VALUES, provinceForCity, canonicalCity, zonedToUtcIso } from '@/lib/events'

export const num = (v: unknown, max = 100000) => {
  if (v === null || v === '' || v === undefined) return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : undefined
}

/** Проверяет и очищает поля карточки, присланные из админки. */
export function cleanPatch(raw: Record<string, unknown>): { patch: Record<string, unknown>; error?: string } {
  const patch: Record<string, unknown> = {}
  const text = (k: string, max: number, required = false) => {
    if (!(k in raw)) return
    const v = plain(raw[k], max)
    if (required && !v) throw new Error(`Поле «${k}» обязательно`)
    patch[k] = v
  }
  try {
    text('title', 200, true)
    text('original_title', 300)
    text('language', 40)
    text('venue_name', 200)
    text('address', 300)
    text('organizer_name', 200)
    text('price_text', 120)
    text('province', 80)
    text('moderation_note', 500)
    if ('summary_ru' in raw) {
      const v = typeof raw.summary_ru === 'string' ? raw.summary_ru.replace(/<[^>]*>/g, '').trim().slice(0, 1500) : ''
      patch.summary_ru = v || null
    }
    if ('city' in raw) {
      const c = canonicalCity(plain(raw.city, 80))
      patch.city = c
      if (!('province' in raw) || !raw.province) patch.province = provinceForCity(c) ?? patch.province ?? null
    }
    if ('category' in raw) {
      if (!(CATEGORY_VALUES as string[]).includes(String(raw.category))) throw new Error('Неизвестная категория')
      patch.category = raw.category
    }
    if ('event_status' in raw) {
      if (!['scheduled', 'cancelled', 'postponed', 'rescheduled'].includes(String(raw.event_status))) throw new Error('Неизвестный статус')
      patch.event_status = raw.event_status
    }
    // Дата и время приходят по Мадриду: date=YYYY-MM-DD, time=HH:MM
    if ('start_date' in raw) {
      const unknown = !raw.start_time
      const iso = zonedToUtcIso(String(raw.start_date), unknown ? '00:00' : String(raw.start_time))
      if (!iso) throw new Error('Некорректная дата начала')
      patch.starts_at = iso
      patch.time_unknown = unknown
    }
    if ('end_date' in raw) {
      if (!raw.end_date) patch.ends_at = null
      else {
        const iso = zonedToUtcIso(String(raw.end_date), String(raw.end_time || '23:59'))
        if (!iso) throw new Error('Некорректная дата окончания')
        patch.ends_at = iso
      }
    }
    if ('is_free' in raw) patch.is_free = raw.is_free === true ? true : raw.is_free === false ? false : null
    for (const k of ['price_min', 'price_max'] as const) {
      if (k in raw) {
        const n = num(raw[k])
        if (n === undefined) throw new Error('Некорректная цена')
        patch[k] = n
      }
    }
    for (const k of ['source_url', 'ticket_url'] as const) {
      if (k in raw) {
        if (!raw[k]) patch[k] = null
        else {
          const u = safeHttpUrl(raw[k])
          if (!u) throw new Error('Некорректная ссылка')
          patch[k] = u
        }
      }
    }
    if ('image_url' in raw) {
      if (!raw.image_url) patch.image_url = null
      else {
        const u = safeHttpsUrl(raw.image_url)
        if (!u) throw new Error('Картинка должна быть по https-ссылке')
        patch.image_url = u
      }
    }
  } catch (e) {
    return { patch, error: e instanceof Error ? e.message : 'Ошибка в данных' }
  }
  return { patch }
}

