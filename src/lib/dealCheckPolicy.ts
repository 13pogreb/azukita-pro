import { isClosedRequestStatus } from '@/lib/requestStatus'

const CALLBACK = /^dealcheck:([yn]):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

export function closedDealButtons(requestId: string) {
  return { inline_keyboard: [[
    { text: 'Да', callback_data: `dealcheck:y:${requestId}` },
    { text: 'Нет', callback_data: `dealcheck:n:${requestId}` },
  ]] }
}

export function parseClosedDealCallback(data: unknown) {
  if (typeof data !== 'string') return null
  const match = CALLBACK.exec(data)
  return match ? { happened: match[1].toLowerCase() === 'y', requestId: match[2].toLowerCase() } : null
}

type Deal = {
  client_id: string | null
  specialist_id: string | null
  event_date: string | null
  status: string | null
  kind?: string | null
}

export function canAnswerClosedDeal(deal: Deal | null | undefined, userId: string, today: string): boolean {
  return Boolean(deal && deal.client_id === userId && deal.specialist_id && deal.specialist_id !== userId &&
    deal.kind !== 'marketing' && isClosedRequestStatus(deal.status) && deal.event_date && deal.event_date < today)
}
