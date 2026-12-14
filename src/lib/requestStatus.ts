// Статусы заявок: подписи и группы для кабинета и CRM.

export const REQUEST_STATUS_LABELS: Record<string, string> = {
  new: 'Новая',
  review: 'Предложены другие условия',
  pending: 'Новая',
  accepted: 'В работе',
  awaiting_payment: 'Ожидает оплаты',
  paid: 'Оплачена клиентом',
  completed: 'Выполнена',
  cancelled: 'Отменена',
  rejected: 'Отклонена',
}

export const OPEN_STATUSES = ['new', 'review', 'pending']
export const IN_WORK_STATUSES = ['accepted', 'awaiting_payment', 'paid']
export const CLOSED_STATUSES = ['cancelled', 'rejected']

// Orders accepted by the specialist or subsequently advanced through payment/completion.
export const CONFIRMED_REQUEST_STATUSES = [...IN_WORK_STATUSES, 'completed']
export const isConfirmedRequestStatus = (status: string | null | undefined) =>
  typeof status === 'string' && CONFIRMED_REQUEST_STATUSES.includes(status)

export const isClosedRequestStatus = (status: string | null | undefined) =>
  typeof status === 'string' && CLOSED_STATUSES.includes(status)
export const DEAL_CHECK_STATUSES = [...CONFIRMED_REQUEST_STATUSES, ...CLOSED_STATUSES]
export const isDealCheckStatus = (status: string | null | undefined) =>
  isConfirmedRequestStatus(status) || isClosedRequestStatus(status)

export function isPossibleCommissionBypass(happened: boolean, currentStatus: string | null | undefined, statusAtAnswer: string | null | undefined) {
  return happened && (isClosedRequestStatus(currentStatus) || isClosedRequestStatus(statusAtAnswer))
}

export function statusLabel(status: string | null | undefined) {
  return REQUEST_STATUS_LABELS[status || 'new'] || status || 'Новая'
}

// Что написать в Telegram, когда статус заявки поменялся
export function statusChangeText(status: string, forClient: boolean, rejectReason?: string | null) {
  const label = statusLabel(status)
  if (forClient) {
    if (status === 'review') return '💬 Специалист предложил другую дату или цену по вашей заявке на AZUKITA PRO. Откройте кабинет, чтобы согласиться или отказаться.'
    if (status === 'rejected' && rejectReason) return `😔 Специалист не сможет взять вашу заявку. Причина: ${rejectReason}.\n\nПосмотрите других специалистов на сайте AZUKITA PRO.`
    if (status === 'accepted') return '✅ Специалист принял вашу заявку на AZUKITA PRO!'
    if (status === 'rejected') return '😔 Специалист не сможет взять вашу заявку. Посмотрите других специалистов на сайте AZUKITA PRO.'
    if (status === 'completed') return '🎉 Заказ отмечен как выполненный. Будем рады вашему отзыву на AZUKITA PRO!'
    return `ℹ️ Статус вашей заявки на AZUKITA PRO: «${label}».`
  }
  if (status === 'cancelled') return '⚠️ Клиент отменил заявку на AZUKITA PRO.'
  if (status === 'accepted') return '✅ Клиент согласился на ваши условия по заявке на AZUKITA PRO!'
  return `ℹ️ Статус заявки на AZUKITA PRO: «${label}».`
}
