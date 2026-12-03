// Соглашение клиента со специалистом. Правила в базе: supabase/agreements.sql

export const DEFAULT_AGREEMENT = `1. Специалист оказывает услугу в дату и в месте, указанные выше. Состав услуги и детали согласованы в чате заявки на AZUKITA PRO.

2. Стоимость указана выше. Предоплата ___% вносится в течение ___ дней после подписания. Остаток оплачивается в день мероприятия.

3. Отмена клиентом: более чем за 30 дней предоплата возвращается полностью; менее чем за 30 дней предоплата не возвращается.

4. Перенос даты возможен один раз, если у специалиста свободна новая дата.

5. Если специалист не может выполнить заказ по своей вине, он возвращает всю полученную сумму.

6. Стороны общаются и вносят изменения через чат заявки на AZUKITA PRO.`

export type AgreementRow = {
  request_id: string
  specialist_id: string
  client_id: string
  body: string
  specialist_signed_at: string
  client_signed_at: string | null
  client_sign_name: string | null
  created_at: string
}

export type AgreementTemplate = { specialist_id: string; enabled: boolean; body: string }

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Шапка соглашения с данными заявки + текст специалиста
export function buildAgreementBody(
  template: string,
  req: {
    event_date: string | null
    city: string | null
    offered_price?: string | null
    budget?: string | null
    deal_amount?: number | null
    client_name?: string | null
  },
  specialistName: string
) {
  const date = req.event_date ? new Date(req.event_date + 'T12:00:00').toLocaleDateString('ru-RU') : '—'
  const price = req.deal_amount != null ? `${req.deal_amount} €` : req.offered_price || req.budget || '—'
  const head = [
    `Специалист: ${specialistName || '—'}`,
    `Клиент: ${req.client_name || '—'}`,
    `Дата мероприятия: ${date}`,
    `Город: ${req.city || '—'}`,
    `Стоимость: ${price}`,
  ].join('\n')
  return `${head}\n\n${template.trim()}`
}
