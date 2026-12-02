// Программа лояльности: 1 балл = 1 €, баллы копятся и тратятся у одного и того же специалиста.
// Правила в базе: supabase/loyalty-program.sql

export const LOYALTY_PERCENTS = [1, 3, 5, 10, 20] as const

export interface LoyaltyProgram {
  specialist_id: string
  enabled: boolean
  percent: number
}

export interface LoyaltyEntry {
  id: string
  client_id: string
  specialist_id: string
  request_id: string | null
  kind: 'earn' | 'spend'
  points: number | string
  percent: number | null
  base_amount: number | string | null
  created_at: string
}

// Статусы заявки, в которых клиент ещё может списать или вернуть баллы
export const LOYALTY_SPEND_STATUSES = ['new', 'review', 'pending', 'accepted', 'awaiting_payment']

// Цена, записанная текстом: «1 500 €» → 1500. Так же считает база (loyalty_parse_amount).
export function parseAmount(s: string | number | null | undefined): number | null {
  if (s == null) return null
  if (typeof s === 'number') return Number.isFinite(s) ? s : null
  const m = s.replace(/\s/g, '').replace(',', '.').match(/\d+(\.\d+)?/)
  return m ? Number(m[0]) : null
}

export function orderAmount(r: { offered_price?: string | null; budget?: string | null }) {
  return parseAmount(r.offered_price) ?? parseAmount(r.budget)
}

// 12.5 → «12,50»; 12 → «12»
export function formatPoints(n: number | string | null | undefined) {
  const v = Number(n || 0)
  return v.toLocaleString('ru-RU', {
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
    maximumFractionDigits: 2,
  })
}

// «1 балл», «2 балла», «5 баллов»; для дробных — «12,50 балла»
export function pointsWord(n: number | string | null | undefined) {
  const v = Math.abs(Number(n || 0))
  if (!Number.isInteger(v)) return 'балла'
  const d10 = v % 10
  const d100 = v % 100
  if (d10 === 1 && d100 !== 11) return 'балл'
  if (d10 >= 2 && d10 <= 4 && (d100 < 12 || d100 > 14)) return 'балла'
  return 'баллов'
}

export function pointsText(n: number | string | null | undefined) {
  return `${formatPoints(n)} ${pointsWord(n)}`
}

export interface LoyaltyBalance {
  counterpartId: string // специалист (для клиента) или клиент (для специалиста)
  balance: number
  earned: number
  spent: number
  lastAt: string
}

// Сводит движения баллов в балансы по специалистам (side = 'specialist') или по клиентам (side = 'client')
export function balancesBy(entries: LoyaltyEntry[], side: 'specialist' | 'client'): LoyaltyBalance[] {
  const map = new Map<string, LoyaltyBalance>()
  for (const e of entries) {
    const id = side === 'specialist' ? e.specialist_id : e.client_id
    const p = Number(e.points || 0)
    const b = map.get(id) || { counterpartId: id, balance: 0, earned: 0, spent: 0, lastAt: e.created_at }
    b.balance += p
    if (p > 0) b.earned += p
    else b.spent += -p
    if (e.created_at > b.lastAt) b.lastAt = e.created_at
    map.set(id, b)
  }
  return [...map.values()]
    .map((b) => ({
      ...b,
      balance: Math.round(b.balance * 100) / 100,
      earned: Math.round(b.earned * 100) / 100,
      spent: Math.round(b.spent * 100) / 100,
    }))
    .sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1))
}
