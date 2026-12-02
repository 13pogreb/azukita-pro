import type { SupabaseClient } from '@supabase/supabase-js'
import { balancesBy, formatPoints, pointsText, type LoyaltyEntry } from '@/lib/loyalty'

// Кнопка под полем ввода в Telegram-боте
export const POINTS_BUTTON = '💎 Мои баллы'
export const MAIN_KEYBOARD = {
  keyboard: [[{ text: POINTS_BUTTON }]],
  resize_keyboard: true,
  is_persistent: true,
}

export function isPointsCommand(text: string) {
  const t = text.toLowerCase()
  return t.startsWith('/points') || t.startsWith('/balance') || t.includes('мои баллы') || t === 'баллы'
}

// Текст «Мои баллы» для клиента: баланс у каждого специалиста
export async function pointsMessage(db: SupabaseClient, userId: string) {
  const { data, error } = await db
    .from('loyalty_ledger')
    .select('*')
    .eq('client_id', userId)
    .order('created_at', { ascending: false })
  if (error) return 'Программа лояльности скоро заработает. Загляните чуть позже!'

  const balances = balancesBy((data || []) as LoyaltyEntry[], 'specialist').filter((b) => b.balance > 0)
  if (balances.length === 0) {
    return (
      '💎 У вас пока нет баллов.\n\n' +
      'Баллы начисляются за выполненные заказы у специалистов со значком «💎 Баллы» на сайте AZUKITA PRO. ' +
      '1 балл = 1 € скидки на следующий заказ у того же специалиста.'
    )
  }

  const ids = balances.map((b) => b.counterpartId)
  const [{ data: people }, { data: programs }] = await Promise.all([
    db.from('profiles').select('id, full_name').in('id', ids),
    db.from('loyalty_programs').select('specialist_id, enabled, percent').in('specialist_id', ids),
  ])
  const names = new Map((people || []).map((p: { id: string; full_name: string | null }) => [p.id, p.full_name]))
  const pct = new Map(
    (programs || []).map((p: { specialist_id: string; enabled: boolean; percent: number }) => [
      p.specialist_id,
      p.enabled ? p.percent : null,
    ])
  )

  const total = balances.reduce((s, b) => s + b.balance, 0)
  const lines = balances.map((b) => {
    const percent = pct.get(b.counterpartId)
    return `• ${names.get(b.counterpartId) || 'Специалист'} — ${pointsText(b.balance)} (= ${formatPoints(b.balance)} €)${
      percent ? `, начисляет ${percent}%` : ''
    }`
  })

  return (
    '💎 Ваши баллы на AZUKITA PRO\n\n' +
    lines.join('\n') +
    `\n\nВсего: ${formatPoints(total)} €\n\n` +
    'Баллы можно потратить только у того специалиста, у которого они накоплены: откройте заявку в личном кабинете и нажмите «Списать баллы».'
  )
}

// Сколько баллов начислено за заявку и какой теперь баланс у этого специалиста (для уведомления)
export async function earnedForRequest(db: SupabaseClient, requestId: string) {
  const { data: earn, error } = await db
    .from('loyalty_ledger')
    .select('client_id, specialist_id, points')
    .eq('request_id', requestId)
    .eq('kind', 'earn')
    .maybeSingle()
  if (error || !earn) return null
  const { data: all } = await db
    .from('loyalty_ledger')
    .select('points')
    .eq('client_id', earn.client_id)
    .eq('specialist_id', earn.specialist_id)
  const balance = (all || []).reduce((s: number, r: { points: number | string }) => s + Number(r.points || 0), 0)
  return { points: Number(earn.points), balance: Math.round(balance * 100) / 100 }
}
