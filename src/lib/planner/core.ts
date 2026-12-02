// «Планер праздника»: типы данных, расчёт сроков задач и общие помощники.

import { getOccasion, type PlanTemplate } from './templates'

export interface PlannerProject {
  id: string
  owner_id: string
  occasion: string
  occasion_custom: string | null
  title: string
  event_date: string | null
  date_note: string | null
  city: string | null
  guests_count: number | null
  budget_total: number | null
  plan_start: string
  created_at: string
}

export interface PlannerTask {
  id: string
  project_id: string
  stage: number
  title: string
  hint: string | null
  due_date: string | null
  category: string | null
  auto_key: string | null
  link: string | null
  optional: boolean
  is_custom: boolean
  done: boolean
  done_at: string | null
  sort: number
}

export interface PlannerBudgetItem {
  id: string
  project_id: string
  title: string
  category: string | null
  planned: number
  sort: number
}

export interface PlannerExpense {
  id: string
  project_id: string
  item_id: string | null
  title: string
  amount: number
  spent_on: string
}

export type TeamStatus = 'searching' | 'off' | 'site' | 'own'

export interface PlannerTeamMember {
  id: string
  project_id: string
  role_key: string
  label: string
  category: string | null
  status: TeamStatus
  request_id: string | null
  contact_name: string | null
  contact_phone: string | null
  price: number | null
  note: string | null
  sort: number
}

// Заявка клиента (из таблицы requests) с именем специалиста
export interface PlannerRequest {
  id: string
  specialist_id: string
  status: string
  event_date: string | null
  budget: string | null
  offered_price: string | null
  created_at: string
  specialist_name: string | null
  specialist_category: string | null
}

// ---------------------------------------------------------------------------
// Даты
// ---------------------------------------------------------------------------
const DAY = 86400000

export function isoToday() {
  return toIso(new Date())
}

export function toIso(d: Date) {
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

export function fromIso(s: string) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(iso: string, days: number) {
  const d = fromIso(iso)
  d.setDate(d.getDate() + days)
  return toIso(d)
}

export function daysBetween(fromIsoDate: string, toIsoDate: string) {
  return Math.round((fromIso(toIsoDate).getTime() - fromIso(fromIsoDate).getTime()) / DAY)
}

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

// '2027-02-12' → '12 февраля 2027' (или без года)
export function formatDay(iso: string | null | undefined, withYear = true) {
  if (!iso) return ''
  const d = fromIso(iso)
  return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`
}

// Подпись срока этапа: «дек» или «янв — фев»
export function monthRange(dates: (string | null)[]) {
  const list = dates.filter(Boolean) as string[]
  if (!list.length) return ''
  list.sort()
  const a = MONTHS_SHORT[fromIso(list[0]).getMonth()]
  const b = MONTHS_SHORT[fromIso(list[list.length - 1]).getMonth()]
  return a === b ? a : `${a} — ${b}`
}

// 1 день, 2 дня, 5 дней
export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100
  const b = a % 10
  if (a > 10 && a < 20) return many
  if (b > 1 && b < 5) return few
  if (b === 1) return one
  return many
}

export function euro(value: number | null | undefined) {
  return `${Math.round(Number(value) || 0).toLocaleString('ru-RU')} €`
}

// ---------------------------------------------------------------------------
// Расписание задач
// ---------------------------------------------------------------------------
// Шаблон написан для «полного» срока (например, год до свадьбы). Если до праздника меньше времени,
// план сжимается: последняя неделя остаётся неделей, остальное делится пропорционально.
function scaleDaysBefore(b: number, available: number, reference: number) {
  if (available >= reference) return b
  if (available > 14) {
    if (b <= 7) return b
    return 7 + ((b - 7) * (available - 7)) / (reference - 7)
  }
  return (b * available) / reference
}

export interface ScheduledTask {
  stage: number
  title: string
  hint: string | null
  due_date: string
  category: string | null
  auto_key: string | null
  link: string | null
  optional: boolean
  sort: number
}

export function referenceDays(plan: PlanTemplate) {
  return plan.stages[0]?.from || 60
}

// Дата праздника, от которой считаем план. Если дату ещё не выбрали — берём «полный» срок от старта.
export function planEventDate(plan: PlanTemplate, planStart: string, eventDate: string | null) {
  return eventDate || addDays(planStart, referenceDays(plan))
}

export function buildSchedule(plan: PlanTemplate, planStart: string, eventDate: string | null): ScheduledTask[] {
  const target = planEventDate(plan, planStart, eventDate)
  const available = Math.max(0, daysBetween(planStart, target))
  const reference = referenceDays(plan)
  const result: ScheduledTask[] = []
  plan.stages.forEach((stage, si) => {
    const n = stage.tasks.length
    stage.tasks.forEach((task, ti) => {
      const before = stage.from > stage.to ? stage.from - ((stage.from - stage.to) * (ti + 1)) / (n + 1) : stage.from
      const scaled = Math.round(scaleDaysBefore(before, available, reference))
      let due = addDays(target, -scaled)
      if (due < planStart) due = planStart
      result.push({
        stage: si + 1,
        title: task.t,
        hint: task.h || null,
        due_date: due,
        category: task.cat || null,
        auto_key: task.auto || null,
        link: task.link || null,
        optional: !!task.opt,
        sort: ti,
      })
    })
  })
  return result
}

// Новые сроки для шаблонных задач после смены даты праздника (свои задачи не трогаем)
export function rescheduleTasks(project: PlannerProject, tasks: PlannerTask[]) {
  const plan = getOccasion(project.occasion).plan
  const schedule = buildSchedule(plan, project.plan_start, project.event_date)
  const byKey = new Map(schedule.map((s) => [`${s.stage}|${s.title}`, s.due_date]))
  return tasks
    .filter((t) => !t.is_custom)
    .map((t) => ({ id: t.id, old: t.due_date, due_date: byKey.get(`${t.stage}|${t.title}`) || t.due_date }))
    .filter((t) => t.due_date && t.due_date !== t.old)
    .map(({ id, due_date }) => ({ id, due_date: due_date as string }))
}

// Задачи, которые закрываются сами, когда в проекте заполнены дата, город, гости или бюджет
export function autoDone(project: PlannerProject, key: string | null) {
  if (key === 'date') return !!project.event_date
  if (key === 'city') return !!project.city
  if (key === 'guests') return !!project.guests_count
  if (key === 'budget') return !!project.budget_total
  return false
}

// Этап, на котором сейчас пара: первый, где остались невыполненные задачи
export function currentStage(tasks: PlannerTask[], stagesCount: number) {
  for (let s = 1; s <= stagesCount; s++) {
    if (tasks.some((t) => t.stage === s && !t.done)) return s
  }
  return stagesCount
}

export function tipOfDay<T>(list: T[]) {
  const day = Math.floor(Date.now() / DAY)
  return { index: day % list.length, item: list[day % list.length] }
}

// Ссылки на каталог и тендер с уже заполненными полями
export function catalogHref(category: string | null) {
  return category ? `/?category=${encodeURIComponent(category)}#catalog` : '/#catalog'
}

export function tenderHref(params: {
  category?: string | null
  date?: string | null
  city?: string | null
  budget?: number | null
  description?: string
}) {
  const q = new URLSearchParams()
  if (params.category) q.set('category', params.category)
  if (params.date) q.set('date', params.date)
  if (params.city) q.set('location', params.city)
  if (params.budget && params.budget > 0) q.set('budget', String(Math.round(params.budget)))
  if (params.description) q.set('desc', params.description)
  const s = q.toString()
  return `/tenders${s ? `?${s}` : ''}`
}

// Текст задачи для тендера: «Свадьба, 60 гостей, Alicante»
export function tenderDescription(project: PlannerProject, roleLabel: string) {
  const occ = getOccasion(project.occasion)
  const parts = [project.occasion === 'other' && project.occasion_custom ? project.occasion_custom : occ.label]
  if (project.guests_count) parts.push(`${project.guests_count} ${plural(project.guests_count, 'гость', 'гостя', 'гостей')}`)
  if (project.city) parts.push(project.city)
  return `${parts.join(', ')}. Нужен специалист: ${roleLabel.toLowerCase()}.`
}

export function requestPrice(r: Pick<PlannerRequest, 'offered_price' | 'budget'>) {
  const raw = r.offered_price || r.budget || ''
  const m = raw.replace(',', '.').match(/\d+(?:\.\d+)?/)
  return m ? Number(m[0]) : 0
}

export function plannerError(e: { message?: string } | null | undefined) {
  const m = e?.message || 'Неизвестная ошибка'
  if (m.includes('does not exist') || m.includes('schema cache') || m.includes('Could not find'))
    return 'Планер ещё не включён: нужно выполнить скрипт supabase/planner.sql в Supabase.'
  if (m.includes('Failed to fetch')) return 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.'
  return m
}
