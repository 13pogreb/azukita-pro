// Топ и клуб AZUKITA PRO: статусы, цены и загрузка из базы (таблица memberships,
// см. supabase/top-pro-club.sql). Пока SQL не запущен, все функции тихо возвращают «нет статуса».

export const TOP_PRICE_MONTH = 10
export const TOP_PRICE_YEAR = 100
export const PRO_FREE_MONTHS = 12

export interface Membership {
  specialist_id: string
  top_until: string | null
  top_plan: string | null
  pro_since: string | null
  pro_until: string | null
  pro_number: number | null
}

export type MembershipMap = Record<string, Membership>

const future = (d: string | null | undefined) => Boolean(d) && new Date(d as string).getTime() > Date.now()

export const isPro = (m: Membership | null | undefined) => future(m?.pro_until)
// Топ купленный или в составе PRO (PRO получает Топ бесплатно)
export const isTop = (m: Membership | null | undefined) => future(m?.top_until) || isPro(m)
// Купленный Топ (без учёта PRO)
export const hasPaidTop = (m: Membership | null | undefined) => future(m?.top_until)

// Чем выше, тем выше в каталоге: PRO, потом Топ, потом остальные
export const statusRank = (m: Membership | null | undefined) => (isPro(m) ? 2 : isTop(m) ? 1 : 0)

export function formatDate(d: string | null | undefined) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function daysLeft(d: string | null | undefined) {
  if (!d) return 0
  return Math.max(0, Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000))
}

export const formatMemberNo = (n: number | null | undefined) => (n ? `№ ${String(n).padStart(3, '0')}` : '№ —')

export const MEMBERSHIP_COLUMNS = 'specialist_id, top_until, top_plan, pro_since, pro_until, pro_number'

// Минимальный интерфейс клиента Supabase, чтобы работать и в браузере, и на сервере
type Db = {
  from: (t: string) => {
    select: (c: string) => PromiseLike<{ data: unknown; error: unknown }> & {
      in: (col: string, v: string[]) => PromiseLike<{ data: unknown; error: unknown }>
      eq: (col: string, v: string) => { maybeSingle: () => PromiseLike<{ data: unknown; error: unknown }> }
    }
  }
}

/** Статусы всех специалистов (или только указанных). Пустой объект, если таблицы ещё нет. */
export async function fetchMemberships(db: unknown, ids?: string[]): Promise<MembershipMap> {
  try {
    const q = (db as Db).from('memberships').select(MEMBERSHIP_COLUMNS)
    const { data, error } = await (ids ? q.in('specialist_id', ids) : q)
    if (error || !Array.isArray(data)) return {}
    const map: MembershipMap = {}
    for (const m of data as Membership[]) map[m.specialist_id] = m
    return map
  } catch {
    return {}
  }
}

export async function fetchMembership(db: unknown, id: string): Promise<Membership | null> {
  try {
    const { data, error } = await (db as Db).from('memberships').select(MEMBERSHIP_COLUMNS).eq('specialist_id', id).maybeSingle()
    if (error) return null
    return (data as Membership) ?? null
  } catch {
    return null
  }
}

/** Сортировка каталога: PRO, Топ, затем как было (новые). Порядок внутри группы сохраняется. */
export function sortByStatus<T extends { id: string }>(list: T[], map: MembershipMap): T[] {
  return list
    .map((item, i) => ({ item, i }))
    .sort((a, b) => statusRank(map[b.item.id]) - statusRank(map[a.item.id]) || a.i - b.i)
    .map((x) => x.item)
}

/** Счётчик просмотров и кликов «Написать» на анкете (для статистики Топ и PRO). */
export function trackProfileEvent(db: unknown, specialistId: string, kind: 'view' | 'contact') {
  try {
    // Один и тот же посетитель в одной вкладке считается один раз
    const key = `azk_ev_${kind}_${specialistId}`
    if (typeof window !== 'undefined') {
      if (window.sessionStorage.getItem(key)) return
      window.sessionStorage.setItem(key, '1')
    }
    const rpc = (db as { rpc: (f: string, a: object) => PromiseLike<unknown> }).rpc
    Promise.resolve(rpc.call(db, 'track_profile_event', { p_specialist: specialistId, p_kind: kind })).catch(() => {})
  } catch {
    // статистика не должна ломать страницу
  }
}

// Связь с администратором (тот же номер, что в подвале сайта)
export const ADMIN_WHATSAPP = '34641551245'
export const whatsappLink = (text: string) => `https://wa.me/${ADMIN_WHATSAPP}?text=${encodeURIComponent(text)}`
