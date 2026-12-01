// Статусы заявок: подписи и группы для кабинета и CRM.

export const REQUEST_STATUS_LABELS: Record<string, string> = {
  new: 'Новая',
  review: 'На рассмотрении',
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

export function statusLabel(status: string | null | undefined) {
  return REQUEST_STATUS_LABELS[status || 'new'] || status || 'Новая'
}

// Что написать в Telegram, когда статус заявки поменялся
export function statusChangeText(status: string, forClient: boolean) {
  const label = statusLabel(status)
  if (forClient) {
    if (status === 'accepted') return '✅ Специалист принял вашу заявку на AZUKITA PRO!'
    if (status === 'rejected') return '😔 Специалист не сможет взять вашу заявку. Посмотрите других специалистов на сайте AZUKITA PRO.'
    if (status === 'completed') return '🎉 Заказ отмечен как выполненный. Будем рады вашему отзыву на AZUKITA PRO!'
    return `ℹ️ Статус вашей заявки на AZUKITA PRO: «${label}».`
  }
  if (status === 'cancelled') return '⚠️ Клиент отменил заявку на AZUKITA PRO.'
  return `ℹ️ Статус заявки на AZUKITA PRO: «${label}».`
}
