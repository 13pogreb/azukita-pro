// «Комната праздника»: общий кабинет клиента и специалиста. Правила в базе: supabase/event-rooms.sql
import { SITE_URL } from '@/lib/site'

export type EventRoom = {
  id: string
  owner_id: string
  client_id: string | null
  request_id: string | null
  title: string
  event_date: string | null
  city: string | null
  venue: string | null
  guests: number | null
  client_name: string | null
  invite_token: string
  gallery_url?: string | null
  team_token?: string
  created_at: string
}

export type RoomMessage = { id: number; room_id: string; sender_id: string; body: string; created_at: string }

export const roomLink = (id: string) => `${SITE_URL}/rooms/${encodeURIComponent(id)}`
export const roomTeamLink = (token: string) => `${SITE_URL}/rooms/team/${encodeURIComponent(token)}`

export type RoomDoc = {
  id: string
  room_id: string
  kind: 'estimate' | 'link' | 'image'
  category: 'estimate' | 'contract' | 'reference' | 'other'
  title: string
  url: string | null
  file_path: string | null
  lines: { title: string; amount: number }[] | null
  total: number | null
  client_ok_at: string | null
  spec_ok_at: string | null
  created_by: string | null
  created_at: string
}

export const ROOM_BUCKET = 'event-rooms'
export const ROOM_MAX_IMAGES = 6

export const euro = (n: number | string | null | undefined) =>
  n === null || n === undefined || n === '' ? '' : `${Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} €`

export type RoomItem = {
  id: string
  room_id: string
  title: string
  due_date: string | null
  assignee_id: string | null
  client_ok_at: string | null
  spec_ok_at: string | null
  spec_ok_by: string | null
  sort: number
  created_by: string | null
  created_at: string
}

export type RoomPerson = {
  user_id: string
  role: 'owner' | 'client' | 'specialist'
  title: string | null
  full_name: string | null
  avatar_url: string | null
}

export type RoomLog = {
  id: number
  actor_id: string | null
  action: string
  details: string | null
  created_at: string
}

export const ROOM_SQL_HINT = 'Комнаты праздника пока не подключены. Администратору нужно запустить supabase/event-rooms.sql.'

export const ROOM_DOCS_SQL_HINT =
  'Эта часть комнаты пока не подключена. Администратору нужно запустить supabase/event-rooms-docs.sql.'

export const roomInviteLink = (token: string) => `${SITE_URL}/rooms/join/${encodeURIComponent(token)}`

// Пункт подтверждён, когда галочки поставили обе стороны
export const itemConfirmed = (it: RoomItem) => Boolean(it.client_ok_at && it.spec_ok_at)

export function roomProgress(items: RoomItem[]) {
  const total = items.length
  const done = items.filter(itemConfirmed).length
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 }
}

// Сколько целых дней до даты (по местному времени). Отрицательное — дата прошла.
export function daysUntil(date: string | null | undefined, now = new Date()): number | null {
  if (!date) return null
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return null
  const target = Date.UTC(y, m - 1, d)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target - today) / 86400000)
}

export function isOverdue(it: RoomItem, now = new Date()) {
  const left = daysUntil(it.due_date, now)
  return left !== null && left < 0 && !itemConfirmed(it)
}

export function formatRoomDate(date: string | null | undefined, withYear = false) {
  if (!date) return ''
  const d = new Date(date + 'T12:00:00')
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) })
}

export function pluralDays(n: number) {
  const a = Math.abs(n) % 100
  const b = a % 10
  if (a > 10 && a < 20) return 'дней'
  if (b === 1) return 'день'
  if (b >= 2 && b <= 4) return 'дня'
  return 'дней'
}

export const LOG_LABELS: Record<string, string> = {
  room_created: 'открыл(а) комнату',
  client_joined: 'присоединился(-ась) к комнате',
  date_changed: 'изменил(а) дату праздника',
  item_added: 'добавил(а) пункт',
  item_renamed: 'изменил(а) текст пункта, галочки сняты',
  item_due_changed: 'перенёс(ла) срок',
  item_deleted: 'удалил(а) пункт',
  client_ok: 'подтвердил(а) как клиент',
  client_unok: 'снял(а) галочку клиента',
  spec_ok: 'подтвердил(а) как специалист',
  spec_unok: 'снял(а) галочку специалиста',
  estimate_added: 'добавил(а) смету',
  estimate_changed: 'изменил(а) смету, галочки сняты',
  estimate_client_ok: 'согласовал(а) смету как клиент',
  estimate_client_unok: 'снял(а) согласие клиента со сметы',
  estimate_spec_ok: 'согласовал(а) смету как специалист',
  estimate_spec_unok: 'снял(а) согласие специалиста со сметы',
  doc_added: 'добавил(а) ссылку',
  image_added: 'добавил(а) картинку-референс',
  doc_deleted: 'удалил(а) документ',
  gallery_set: 'указал(а) ссылку на галерею',
  member_added: 'добавил(а) в команду',
  member_joined: 'присоединился(-ась) к команде',
  member_left: 'вышел(-ла) из команды',
  member_removed: 'убрал(а) из команды',
  item_assigned: 'назначил(а) пункт',
}

// Стартовые договорённости по категории специалиста.
// days — за сколько дней до праздника срок (null — без срока).
type TemplateItem = { title: string; days: number | null }

const COMMON: TemplateItem[] = [
  { title: 'Дата, время и адрес подтверждены', days: 60 },
  { title: 'Цена и что в неё входит согласованы', days: 60 },
  { title: 'Предоплата внесена', days: 45 },
  { title: 'Условия отмены и переноса понятны обеим сторонам', days: 45 },
]
const FINAL: TemplateItem[] = [
  { title: 'Контакт на месте в день праздника', days: 3 },
  { title: 'Остаток оплаты внесён', days: 0 },
]

const BY_GROUP: { match: string[]; items: TemplateItem[] }[] = [
  {
    match: ['Фотограф', 'Видеограф', 'Аэросъёмка', 'Контент-мейкер', 'Фотобудка'],
    items: [
      { title: 'Список обязательных кадров и людей согласован', days: 21 },
      { title: 'Референсы по стилю съёмки собраны', days: 21 },
      { title: 'Тайминг съёмки сверен с ведущим', days: 7 },
      { title: 'Срок и формат сдачи материалов согласованы', days: 7 },
    ],
  },
  {
    match: ['Ведущий', 'DJ', 'Музыкант', 'Вокалист', 'Саксофонист', 'Кавер-группа', 'Церемониймейстер', 'Прокат звука'],
    items: [
      { title: 'Сценарий и тайминг вечера утверждены', days: 21 },
      { title: 'Плейлист: обязательные и запрещённые песни', days: 14 },
      { title: 'Список гостей для интерактивов', days: 10 },
      { title: 'Техника и подключение на площадке проверены', days: 3 },
    ],
  },
  {
    match: ['Кейтеринг', 'Повар', 'Кондитер', 'Бармен', 'Кальянный кейтеринг'],
    items: [
      { title: 'Меню согласовано', days: 30 },
      { title: 'Дегустация проведена', days: 21 },
      { title: 'Аллергии и особые блюда учтены', days: 14 },
      { title: 'Точное число гостей передано', days: 7 },
    ],
  },
  {
    match: ['Декоратор', 'Флорист', 'Прокат декора', 'Прокат мебели', 'Световое оборудование'],
    items: [
      { title: 'Цвета и стиль согласованы', days: 45 },
      { title: 'Эскиз или мудборд утверждён', days: 30 },
      { title: 'Время монтажа и демонтажа согласовано с площадкой', days: 10 },
    ],
  },
  {
    match: ['Аниматор', 'Фокусник', 'Детские праздники', 'Шоу мыльных пузырей', 'Артист', 'Танцевальное шоу', 'Квизы и игры'],
    items: [
      { title: 'Программа и длительность согласованы', days: 21 },
      { title: 'Возраст и число участников переданы', days: 10 },
      { title: 'Место для выступления и гримёрка', days: 5 },
    ],
  },
  {
    match: ['Визажист', 'Стилист', 'Парикмахер'],
    items: [
      { title: 'Пробный образ сделан', days: 30 },
      { title: 'Время и место сборов согласованы', days: 7 },
    ],
  },
  {
    match: ['Координатор', 'Организатор', 'Площадка'],
    items: [
      { title: 'Бюджет праздника согласован', days: 90 },
      { title: 'Команда подрядчиков собрана', days: 60 },
      { title: 'Общий тайминг дня утверждён', days: 14 },
      { title: 'Рассадка гостей готова', days: 7 },
    ],
  },
]

// Шаблон для специалиста по его категориям (строка «Фотограф, Видеограф»)
export function templateFor(categories: string | null | undefined): TemplateItem[] {
  const cats = (categories || '').split(',').map((s) => s.trim())
  const group = BY_GROUP.find((g) => g.match.some((m) => cats.includes(m)))
  return [...COMMON, ...(group?.items || []), ...FINAL]
}

// Срок пункта: дата праздника минус days. Не раньше сегодняшнего дня.
export function templateDue(eventDate: string | null, days: number | null, now = new Date()): string | null {
  if (!eventDate || days === null) return null
  const [y, m, d] = eventDate.split('-').map(Number)
  const due = new Date(Date.UTC(y, m - 1, d - days))
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const pick = due < today ? today : due
  return pick.toISOString().slice(0, 10)
}

// Понятный текст ошибок из базы
export function roomError(message: string | undefined): string {
  const m = message || ''
  if (m.includes('ONLY_SPECIALIST')) return 'Это может сделать только специалист.'
  if (m.includes('NOT_SPECIALIST')) return 'Добавить в команду можно только специалиста.'
  if (m.includes('NOT_OWNER')) return 'Это может сделать только специалист, который открыл комнату.'
  if (m.includes('NOT_YOUR_REQUEST')) return 'Это не ваша заявка.'
  if (m.includes('ROOM_TAKEN')) return 'В эту комнату уже вошёл другой клиент. Попросите специалиста прислать новую ссылку.'
  if (m.includes('ROOM_NOT_FOUND')) return 'Приглашение не найдено. Возможно, ссылку заменили на новую.'
  if (m.includes('CONFIRMED')) return 'Пункт уже подтвердили обе стороны, его нельзя удалить.'
  if (m.includes('NOT_ALLOWED')) return 'Этот пункт может изменить только тот, кто его добавил, или хозяин комнаты.'
  if (m.includes('EMPTY_TITLE')) return 'Напишите название.'
  if (m.includes('TOO_MANY_IMAGES')) return `Можно загрузить не больше ${ROOM_MAX_IMAGES} картинок. Остальные добавьте ссылкой на Pinterest или Google Диск.`
  if (m.includes('TOO_MANY')) return 'В комнате слишком много записей.'
  if (m.includes('BAD_URL')) return 'Ссылка должна начинаться с https://'
  if (m.includes('EMPTY_ESTIMATE')) return 'Добавьте в смету хотя бы одну строку.'
  if (m.includes('BAD_AMOUNT')) return 'Проверьте суммы в смете.'
  if (m.includes('row-level security') || m.includes('mime') || m.includes('size')) return 'Не получилось загрузить картинку. Попробуйте JPG или PNG поменьше.'
  if (m.includes('does not exist') || m.includes('schema cache')) return ROOM_DOCS_SQL_HINT
  return 'Не получилось. Обновите страницу и попробуйте ещё раз.'
}
