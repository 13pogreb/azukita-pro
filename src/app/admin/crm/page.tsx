'use client'

import { toast } from '@/components/ui/Toaster'
import Link from 'next/link'
import RestaurantLeads from '@/components/admin/RestaurantLeads'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useEffect, useMemo, useState } from 'react'
import { pairKey } from '@/lib/referrals'
import {
  REQUEST_STATUS_LABELS,
  OPEN_STATUSES,
  IN_WORK_STATUSES,
  CLOSED_STATUSES,
  isPossibleCommissionBypass,
  statusLabel,
} from '@/lib/requestStatus'
import Icon from '@/components/ui/Icon'

interface CrmRequest {
  id: string
  specialist_id: string
  client_id: string | null
  client_name: string
  client_phone: string
  event_date: string | null
  city: string | null
  budget: string | null
  offered_price: string | null
  message: string | null
  status: string | null
  created_at: string
  updated_at: string | null
  proposed_date?: string | null
  proposed_price?: string | null
  proposal_note?: string | null
  reject_reason?: string | null
  deal_amount?: number | null // сумму указывает специалист при «Выполнена»
  loyalty_discount?: number | string | null // скидка баллами программы лояльности, €
  own_client?: boolean // клиент пришёл по реферальной ссылке этого специалиста: комиссия 0%
  client_check?: { happened: boolean; amount: number | null; created_at: string; status_at_answer: string | null } | null // ответ клиента после мероприятия
}

interface CrmData {
  request_id: string
  deal_amount: number | null
  commission_percent: number | null
  commission_paid: boolean
  commission_paid_at: string | null
  admin_note: string | null
  last_reminded_at: string | null
}

interface Person {
  id: string
  full_name: string | null
  category: string | null
}

type Stage = 'new' | 'work' | 'done' | 'paid' | 'closed'
type Tab = 'dashboard' | 'board' | 'table' | 'restaurant-leads'

const ADMIN_EMAIL = '13.pogrebnyak@gmail.com'
const DEFAULT_PERCENT = 10
const DAY = 24 * 60 * 60 * 1000

const STAGES: { id: Stage; title: string; accent: string }[] = [
  { id: 'new', title: 'Новые', accent: 'border-amber-500/40 text-amber-300' },
  { id: 'work', title: 'В работе', accent: 'border-sky-500/40 text-sky-300' },
  { id: 'done', title: 'Выполнены · ждём комиссию', accent: 'border-violet-500/40 text-violet-300' },
  { id: 'paid', title: 'Комиссия оплачена', accent: 'border-emerald-500/40 text-emerald-300' },
  { id: 'closed', title: 'Отменены', accent: 'border-zinc-600 text-zinc-400' },
]

function isTurnkeyRequest(r: CrmRequest, crm?: CrmData): boolean {
  return Boolean(
    r.message?.startsWith('[Под ключ]') ||
      crm?.admin_note?.toLowerCase().includes('под ключ')
  )
}

function stageOf(r: CrmRequest, crm?: CrmData): Stage {
  const s = r.status || 'new'
  // Со «своего клиента» специалиста комиссии нет, ждать нечего
  if (s === 'completed') return crm?.commission_paid || r.own_client ? 'paid' : 'done'
  if (IN_WORK_STATUSES.includes(s)) return 'work'
  if (CLOSED_STATUSES.includes(s)) return 'closed'
  return 'new'
}

// Сумма сделки: ваша правка в CRM важнее суммы, которую указал специалист
function dealAmountOf(r: CrmRequest, crm?: CrmData) {
  return crm?.deal_amount ?? r.deal_amount ?? (r.client_check?.happened ? r.client_check.amount : null) ?? null
}

// Скидку баллами оплачивает специалист, поэтому комиссия считается от суммы после скидки
function discountOf(r: CrmRequest) {
  return Number(r.loyalty_discount || 0)
}

function commissionOf(r: CrmRequest, crm?: CrmData) {
  const amount = dealAmountOf(r, crm)
  if (!amount) return 0
  const pct = crm?.commission_percent ?? (r.own_client ? 0 : DEFAULT_PERCENT)
  return Math.round(Math.max(amount - discountOf(r), 0) * pct) / 100
}

// Почему заявка «зависла» (пусто — всё в порядке)
function problemsOf(r: CrmRequest, crm: CrmData | undefined, now: number): string[] {
  const s = r.status || 'new'
  const out: string[] = []
  // Ответ клиента после мероприятия против того, что отметил специалист
  const cc = r.client_check
  if (cc?.happened) {
    if (isPossibleCommissionBypass(cc.happened, s, cc.status_at_answer)) {
      const closedStatus = CLOSED_STATUSES.includes(s) ? s : cc.status_at_answer
      out.push(`Возможный обход комиссии: клиент подтвердил, что мероприятие состоялось, а заявка «${statusLabel(closedStatus)}»`)
    } else if (s !== 'completed') {
      out.push('Клиент подтвердил мероприятие, а специалист не отметил «Выполнена»')
    }
    const specAmount = crm?.deal_amount ?? r.deal_amount
    if (cc.amount != null && specAmount != null && Number(cc.amount) > Number(specAmount) + 1) {
      out.push(`Клиент указал сумму ${money(Number(cc.amount))} €, а специалист ${money(Number(specAmount))} €`)
    }
  }
  if (s === 'review') {
    if (now - new Date(r.updated_at || r.created_at).getTime() > DAY) {
      out.push('Клиент не ответил на предложение больше суток')
    }
  } else if (OPEN_STATUSES.includes(s) && now - new Date(r.created_at).getTime() > DAY) {
    out.push('Специалист не ответил больше суток')
  }
  if (r.event_date && (OPEN_STATUSES.includes(s) || IN_WORK_STATUSES.includes(s))) {
    const eventEnd = new Date(r.event_date + 'T23:59:59').getTime()
    if (eventEnd < now) out.push('Дата мероприятия прошла, а заявка не закрыта')
  }
  if (s === 'completed' && !crm?.commission_paid && commissionOf(r, crm) > 0) {
    const since = new Date(r.updated_at || r.created_at).getTime()
    if (now - since > 7 * DAY) out.push('Комиссия не оплачена больше недели')
  }
  return out
}

function money(n: number) {
  return n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })
}

function reminderTemplate(r: CrmRequest, problems: string[]) {
  const who = r.client_name || 'клиента'
  const when = r.event_date ? ` на ${new Date(r.event_date).toLocaleDateString('ru-RU')}` : ''
  if (problems[0]?.startsWith('Специалист не ответил'))
    return `Здравствуйте! У вас есть заявка от ${who}${when}, на которую вы ещё не ответили. Пожалуйста, откройте личный кабинет и примите или отклоните её.`
  if (problems[0]?.startsWith('Дата мероприятия'))
    return `Здравствуйте! Мероприятие ${who}${when} уже прошло. Пожалуйста, отметьте в личном кабинете, выполнен ли заказ.`
  if (r.status === 'completed')
    return `Здравствуйте! Спасибо за выполненный заказ ${who}${when}. Напоминаем об оплате комиссии сервису AZUKITA PRO.`
  return `Здравствуйте! Напоминаем о заявке от ${who}${when}. Пожалуйста, проверьте её в личном кабинете.`
}

export default function CrmPage() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )

  const [loading, setLoading] = useState(true)
  const [requests, setRequests] = useState<CrmRequest[]>([])
  const [people, setPeople] = useState<Record<string, Person>>({})
  const [crm, setCrm] = useState<Record<string, CrmData>>({})
  const [crmMissing, setCrmMissing] = useState(false)
  const [now, setNow] = useState(0) // время ставится после загрузки

  const [tab, setTab] = useState<Tab>('dashboard')
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState<Stage | 'all'>('all')
  const [specialistFilter, setSpecialistFilter] = useState('all')
  const [cityFilter, setCityFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [onlyStuck, setOnlyStuck] = useState(false)
  const [onlyTurnkey, setOnlyTurnkey] = useState(false)

  const [openId, setOpenId] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState<Stage | null>(null)

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user || user.email !== ADMIN_EMAIL) {
        toast('Доступ запрещен. Только для администратора!', true)
        window.location.href = '/'
        return
      }

      const [reqRes, profRes, crmRes, refRes, checkRes] = await Promise.all([
        supabase.from('requests').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, full_name, category'),
        supabase.from('request_crm').select('*'),
        // Свои клиенты специалистов (supabase/referrals.sql); если SQL не запущен — пусто
        supabase.from('referrals').select('client_id, specialist_id'),
        // Ответы клиентов после мероприятия (supabase/deal-confirmations.sql)
        supabase.from('deal_confirmations').select('request_id, happened, amount, created_at, status_at_answer'),
      ])

      setNow(Date.now())
      const own = new Set(
        ((refRes.data || []) as { client_id: string; specialist_id: string }[]).map((x) => pairKey(x.client_id, x.specialist_id))
      )
      const checks: Record<string, NonNullable<CrmRequest['client_check']>> = {}
      ;((checkRes.data || []) as { request_id: string; happened: boolean; amount: number | null; created_at: string; status_at_answer: string | null }[]).forEach(
        (c) => (checks[c.request_id] = { happened: c.happened, amount: c.amount != null ? Number(c.amount) : null, created_at: c.created_at, status_at_answer: c.status_at_answer })
      )
      setRequests(
        ((reqRes.data || []) as CrmRequest[]).map((r) => ({
          ...r,
          own_client: own.has(pairKey(r.client_id, r.specialist_id)),
          client_check: checks[r.id] || null,
        }))
      )
      const pmap: Record<string, Person> = {}
      ;((profRes.data || []) as Person[]).forEach((p) => (pmap[p.id] = p))
      setPeople(pmap)

      if (crmRes.error) {
        setCrmMissing(true)
      } else {
        const cmap: Record<string, CrmData> = {}
        ;((crmRes.data || []) as CrmData[]).forEach((c) => (cmap[c.request_id] = c))
        setCrm(cmap)
      }
      setLoading(false)
    }
    load()
  }, [supabase])

  const specialistName = (id: string) => people[id]?.full_name || 'Специалист без имени'

  const cities = useMemo(
    () => [...new Set(requests.map((r) => r.city?.trim()).filter(Boolean) as string[])].sort(),
    [requests]
  )
  const specialistsInRequests = useMemo(
    () =>
      [...new Set(requests.map((r) => r.specialist_id))]
        .map((id) => ({ id, name: people[id]?.full_name || 'Специалист без имени' }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [requests, people]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return requests.filter((r) => {
      const c = crm[r.id]
      if (stageFilter !== 'all' && stageOf(r, c) !== stageFilter) return false
      if (specialistFilter !== 'all' && r.specialist_id !== specialistFilter) return false
      if (cityFilter !== 'all' && (r.city?.trim() || '') !== cityFilter) return false
      const created = r.created_at.slice(0, 10)
      if (dateFrom && created < dateFrom) return false
      if (dateTo && created > dateTo) return false
      if (onlyStuck && problemsOf(r, c, now).length === 0) return false
      if (onlyTurnkey && !isTurnkeyRequest(r, c)) return false
      if (q) {
        const hay = [
          r.client_name,
          r.client_phone,
          r.city,
          r.message,
          people[r.specialist_id]?.full_name,
          c?.admin_note,
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [requests, crm, people, search, stageFilter, specialistFilter, cityFilter, dateFrom, dateTo, onlyStuck, onlyTurnkey, now])

  // ---------- Сохранение ----------

  const saveCrm = async (requestId: string, patch: Partial<CrmData>) => {
    if (crmMissing) {
      toast('Сначала выполните SQL-скрипт crm.sql в Supabase (см. жёлтую плашку вверху).', true)
      return false
    }
    const row = { request_id: requestId, ...patch, updated_at: new Date().toISOString() }
    const { data, error } = await supabase
      .from('request_crm')
      .upsert(row, { onConflict: 'request_id' })
      .select()
      .single()
    if (error) {
      toast('Не удалось сохранить: ' + error.message, true)
      return false
    }
    setCrm((prev) => ({ ...prev, [requestId]: data as CrmData }))
    return true
  }

  const saveStatus = async (requestId: string, status: string) => {
    const updated_at = new Date().toISOString()
    const { data, error } = await supabase
      .from('requests')
      .update({ status, updated_at })
      .eq('id', requestId)
      .select('id')
    if (error || !data?.length) {
      toast(
        'Не удалось сменить статус' +
          (error ? ': ' + error.message : '. Скорее всего, ещё не выполнен SQL-скрипт crm.sql в Supabase.'), true
      )
      return false
    }
    setRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status, updated_at } : r)))
    return true
  }

  const moveToStage = async (r: CrmRequest, stage: Stage) => {
    const current = stageOf(r, crm[r.id])
    if (current === stage) return
    if (stage === 'new') await saveStatus(r.id, 'new')
    else if (stage === 'work') await saveStatus(r.id, 'accepted')
    else if (stage === 'closed') await saveStatus(r.id, 'cancelled')
    else {
      if (r.status !== 'completed' && !(await saveStatus(r.id, 'completed'))) return
      const paid = stage === 'paid'
      if (paid !== Boolean(crm[r.id]?.commission_paid)) {
        await saveCrm(r.id, { commission_paid: paid, commission_paid_at: paid ? new Date().toISOString() : null })
      }
    }
  }

  // ---------- Цифры для дашборда ----------

  const stats = useMemo(() => {
    const week = requests.filter((r) => now - new Date(r.created_at).getTime() <= 7 * DAY).length
    const month = requests.filter((r) => now - new Date(r.created_at).getTime() <= 30 * DAY).length
    const completed = requests.filter((r) => r.status === 'completed')
    const decided = requests.filter((r) => !OPEN_STATUSES.includes(r.status || 'new'))
    const conversion = decided.length ? Math.round((completed.length / decided.length) * 100) : 0
    let received = 0
    let owed = 0
    let noAmount = 0
    const bySpec: Record<string, { total: number; done: number; received: number; owed: number; stuck: number }> = {}
    let stuck = 0
    requests.forEach((r) => {
      const c = crm[r.id]
      const s = (bySpec[r.specialist_id] ||= { total: 0, done: 0, received: 0, owed: 0, stuck: 0 })
      s.total++
      const isStuck = problemsOf(r, c, now).length > 0
      if (isStuck) {
        stuck++
        s.stuck++
      }
      if (r.status === 'completed') {
        s.done++
        const fee = commissionOf(r, c)
        if (!dealAmountOf(r, c)) noAmount++
        if (c?.commission_paid) {
          received += fee
          s.received += fee
        } else {
          owed += fee
          s.owed += fee
        }
      }
    })
    const top = Object.entries(bySpec)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.done - a.done || b.total - a.total)
    return { week, month, total: requests.length, completed: completed.length, conversion, received, owed, noAmount, stuck, top }
  }, [requests, crm, now])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка CRM...
      </div>
    )
  }

  const opened = openId ? requests.find((r) => r.id === openId) || null : null

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-zinc-800 pb-6 gap-4">
          <div>
            <h1 className="text-2xl font-light tracking-wide text-amber-100">CRM заявок</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
              Статусы, напоминания, комиссия и заметки
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/admin/prokonkurs"
              className="px-5 py-2.5 bg-zinc-900 border border-amber-500/40 hover:border-amber-500 rounded-full text-xs uppercase tracking-wider text-amber-200 transition"
            >
              Digital и Академия
            </Link>
            <Link
              href="/admin"
              className="px-5 py-2.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition"
            >
              ← Админка
            </Link>
          </div>
        </div>

        {crmMissing && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            Чтобы сохранять комиссию, заметки и менять статусы отсюда, один раз выполните скрипт{' '}
            <span className="font-mono">supabase/crm.sql</span> в Supabase → SQL Editor. Пока можно только смотреть.
          </div>
        )}

        {/* Вкладки */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['dashboard', 'Дашборд'],
              ['board', 'Колонки'],
              ['table', 'Таблица'],
              ['restaurant-leads', 'Лиды ресторанов'],
            ] as [Tab, string][]
          ).map(([id, title]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-5 py-2 rounded-full text-xs uppercase tracking-wider border transition ${
                tab === id
                  ? 'bg-amber-500 text-zinc-950 border-amber-500 font-bold'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              {title}
            </button>
          ))}
        </div>

        {tab === 'restaurant-leads' ? <RestaurantLeads /> : tab === 'dashboard' ? (
          <Dashboard
            stats={stats}
            specialistName={specialistName}
            onShowStuck={() => {
              setOnlyStuck(true)
              setTab('table')
            }}
            onShowSpecialist={(id) => {
              setSpecialistFilter(id)
              setTab('table')
            }}
          />
        ) : (
          <>
            {/* Фильтры */}
            <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск: имя, телефон, специалист, заметка…"
                className="lg:col-span-2 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none"
              />
              {tab === 'table' && (
                <select
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value as Stage | 'all')}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200"
                >
                  <option value="all">Все статусы</option>
                  {STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={specialistFilter}
                onChange={(e) => setSpecialistFilter(e.target.value)}
                className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200"
              >
                <option value="all">Все специалисты</option>
                {specialistsInRequests.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200"
              >
                <option value="all">Все города</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-xs text-zinc-300 px-1">
                <input type="checkbox" checked={onlyStuck} onChange={(e) => setOnlyStuck(e.target.checked)} />
                Только зависшие
              </label>
              <label className="flex items-center gap-2 text-xs text-amber-200 px-1">
                <input type="checkbox" checked={onlyTurnkey} onChange={(e) => setOnlyTurnkey(e.target.checked)} />
                Только «Под ключ»
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-500">
                С
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-2 text-xs text-zinc-200"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-zinc-500">
                По
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-2 text-xs text-zinc-200"
                />
              </label>
              <div className="flex items-center justify-between gap-2 lg:col-span-4 text-xs text-zinc-500">
                <span>Найдено: {filtered.length}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setStageFilter('all')
                    setSpecialistFilter('all')
                    setCityFilter('all')
                    setDateFrom('')
                    setDateTo('')
                    setOnlyStuck(false)
                    setOnlyTurnkey(false)
                  }}
                  className="text-zinc-400 hover:text-amber-300 underline underline-offset-4"
                >
                  Сбросить фильтры
                </button>
              </div>
            </section>

            {tab === 'board' ? (
              <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
                {STAGES.map((stage) => {
                  const items = filtered.filter((r) => stageOf(r, crm[r.id]) === stage.id)
                  return (
                    <div
                      key={stage.id}
                      onDragOver={(e) => {
                        e.preventDefault()
                        setDragOver(stage.id)
                      }}
                      onDragLeave={() => setDragOver((s) => (s === stage.id ? null : s))}
                      onDrop={(e) => {
                        e.preventDefault()
                        setDragOver(null)
                        const r = requests.find((x) => x.id === dragId)
                        setDragId(null)
                        if (r) moveToStage(r, stage.id)
                      }}
                      className={`rounded-2xl border bg-zinc-900/50 p-3 min-h-[200px] space-y-3 transition ${
                        dragOver === stage.id ? 'border-amber-400 bg-amber-500/5' : 'border-zinc-800'
                      }`}
                    >
                      <div className={`flex items-center justify-between border-b pb-2 ${stage.accent}`}>
                        <span className="text-[11px] uppercase tracking-widest font-medium">{stage.title}</span>
                        <span className="text-xs">{items.length}</span>
                      </div>
                      {items.map((r) => {
                        const c = crm[r.id]
                        const problems = problemsOf(r, c, now)
                        return (
                          <div
                            key={r.id}
                            draggable
                            onDragStart={() => setDragId(r.id)}
                            onClick={() => setOpenId(r.id)}
                            className={`cursor-pointer rounded-xl border bg-zinc-950 p-3 space-y-1.5 hover:border-zinc-600 transition ${
                              problems.length ? 'border-red-500/50' : 'border-zinc-800'
                            }`}
                          >
                            <div className="text-sm text-amber-100 font-medium truncate">
                              {r.client_name}
                              {isTurnkeyRequest(r, c) && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40">
                                  🔑 Под ключ
                                </span>
                              )}
                              {r.own_client && <span className="ml-1.5 text-[10px] text-emerald-300"><Icon name="friends" className="az-ii" /> свой · 0%</span>}
                            </div>
                            <div className="text-xs text-zinc-400 truncate">→ {specialistName(r.specialist_id)}</div>
                            <div className="flex flex-wrap gap-x-3 text-[11px] text-zinc-500">
                              <span>Событие: {r.event_date ? fmtDate(r.event_date) : '—'}</span>
                              {r.city && <span>{r.city}</span>}
                            </div>
                            {(stage.id === 'done' || stage.id === 'paid') && (
                              <div className="text-[11px] text-emerald-400">
                                {dealAmountOf(r, c)
                                  ? `Комиссия: ${money(commissionOf(r, c))}${discountOf(r) > 0 ? ` · 💎 −${money(discountOf(r))} €` : ''}`
                                  : 'Сумма сделки не указана'}
                              </div>
                            )}
                            {problems.map((p) => (
                              <div key={p} className="text-[11px] text-red-400">
                                ⚠ {p}
                              </div>
                            ))}
                            {c?.admin_note && (
                              <div className="text-[11px] text-zinc-500 italic truncate"><Icon name="pen" className="az-ii" /> {c.admin_note}</div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            ) : (
              <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 overflow-x-auto">
                {filtered.length === 0 ? (
                  <div className="text-center py-10 text-zinc-500 text-xs uppercase tracking-widest">
                    Ничего не найдено
                  </div>
                ) : (
                  <table className="m-cards w-full text-left text-sm">
                    <thead className="text-[10px] uppercase tracking-widest text-zinc-500 border-b border-zinc-800">
                      <tr>
                        <th className="pb-3 pr-3 font-medium">Создана</th>
                        <th className="pb-3 pr-3 font-medium">Клиент</th>
                        <th className="pb-3 pr-3 font-medium">Специалист</th>
                        <th className="pb-3 pr-3 font-medium">Событие</th>
                        <th className="pb-3 pr-3 font-medium">Город</th>
                        <th className="pb-3 pr-3 font-medium">Статус</th>
                        <th className="pb-3 pr-3 font-medium">Комиссия</th>
                        <th className="pb-3 font-medium">Внимание</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                      {filtered.map((r) => {
                        const c = crm[r.id]
                        const problems = problemsOf(r, c, now)
                        const stage = stageOf(r, c)
                        return (
                          <tr
                            key={r.id}
                            onClick={() => setOpenId(r.id)}
                            className="hover:bg-zinc-800/30 transition cursor-pointer"
                          >
                            <td data-label="Создана" className="py-3 pr-3 text-xs text-zinc-500 font-mono">{fmtDate(r.created_at)}</td>
                            <td data-label="Клиент" className="py-3 pr-3">
                              <div className="text-amber-100">
                                {r.client_name}
                                {isTurnkeyRequest(r, c) && (
                                  <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40">
                                    🔑 Под ключ
                                  </span>
                                )}
                                {r.own_client && <span className="ml-1.5 text-[10px] text-emerald-300"><Icon name="friends" className="az-ii" /> свой · 0%</span>}
                              </div>
                              <div className="text-xs font-mono text-emerald-400">{r.client_phone}</div>
                            </td>
                            <td data-label="Специалист" className="py-3 pr-3 text-xs text-amber-300">{specialistName(r.specialist_id)}</td>
                            <td data-label="Событие" className="py-3 pr-3 text-xs font-mono">{r.event_date ? fmtDate(r.event_date) : '—'}</td>
                            <td data-label="Город" className="py-3 pr-3 text-xs">{r.city || '—'}</td>
                            <td data-label="Статус" className="py-3 pr-3">
                              <span
                                className={`text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full border whitespace-nowrap ${
                                  STAGES.find((s) => s.id === stage)?.accent
                                }`}
                              >
                                {stage === 'paid' ? 'Комиссия оплачена' : statusLabel(r.status)}
                              </span>
                              {r.status === 'rejected' && r.reject_reason && (
                                <div className="text-[11px] text-zinc-500 mt-1">{r.reject_reason}</div>
                              )}
                            </td>
                            <td data-label="Комиссия" className="py-3 pr-3 text-xs">
                              {r.status === 'completed' ? (
                                dealAmountOf(r, c) ? (
                                  <span className={c?.commission_paid ? 'text-emerald-400' : 'text-violet-300'}>
                                    {money(commissionOf(r, c))} {c?.commission_paid ? '✓' : '(должен)'}
                                  </span>
                                ) : (
                                  <span className="text-zinc-500">не указана</span>
                                )
                              ) : (
                                '—'
                              )}
                            </td>
                            <td data-label="Внимание" className="py-3 text-xs text-red-400">{problems.join('; ') || ''}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {opened && (
        <RequestPanel
          key={opened.id}
          request={opened}
          crm={crm[opened.id]}
          specialist={people[opened.specialist_id]}
          problems={problemsOf(opened, crm[opened.id], now)}
          onClose={() => setOpenId(null)}
          onStatus={(s) => saveStatus(opened.id, s)}
          onSaveCrm={(patch) => saveCrm(opened.id, patch)}
          onReminded={(at) =>
            setCrm((prev) => ({
              ...prev,
              [opened.id]: {
                ...(prev[opened.id] || {
                  request_id: opened.id,
                  deal_amount: null,
                  commission_percent: null,
                  commission_paid: false,
                  commission_paid_at: null,
                  admin_note: null,
                }),
                last_reminded_at: at,
              },
            }))
          }
        />
      )}
    </main>
  )
}

// ---------- Дашборд ----------

function Dashboard({
  stats,
  specialistName,
  onShowStuck,
  onShowSpecialist,
}: {
  stats: {
    week: number
    month: number
    total: number
    completed: number
    conversion: number
    received: number
    owed: number
    noAmount: number
    stuck: number
    top: { id: string; total: number; done: number; received: number; owed: number; stuck: number }[]
  }
  specialistName: (id: string) => string
  onShowStuck: () => void
  onShowSpecialist: (id: string) => void
}) {
  const tiles: { label: string; value: string; hint?: string; cls?: string; onClick?: () => void }[] = [
    { label: 'Заявок за 7 дней', value: String(stats.week) },
    { label: 'Заявок за 30 дней', value: String(stats.month), hint: `Всего: ${stats.total}` },
    {
      label: 'Выполнено',
      value: `${stats.conversion}%`,
      hint: `${stats.completed} из принятых в работу или закрытых`,
    },
    { label: 'Комиссия получена', value: money(stats.received), cls: 'text-emerald-400' },
    {
      label: 'Вам должны',
      value: money(stats.owed),
      cls: 'text-violet-300',
      hint: stats.noAmount ? `Ещё у ${stats.noAmount} выполненных не указана сумма` : undefined,
    },
    {
      label: 'Зависшие заявки',
      value: String(stats.stuck),
      cls: stats.stuck ? 'text-red-400' : 'text-zinc-200',
      hint: stats.stuck ? 'Нажмите, чтобы посмотреть' : 'Всё в порядке',
      onClick: stats.stuck ? onShowStuck : undefined,
    },
  ]
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {tiles.map((t) => (
          <button
            key={t.label}
            type="button"
            disabled={!t.onClick}
            onClick={t.onClick}
            className="text-left bg-zinc-900/60 border border-zinc-800 rounded-2xl p-5 enabled:hover:border-zinc-600 transition disabled:cursor-default"
          >
            <div className="text-[10px] uppercase tracking-widest text-zinc-500">{t.label}</div>
            <div className={`text-3xl font-light mt-2 ${t.cls || 'text-amber-100'}`}>{t.value}</div>
            {t.hint && <div className="text-[11px] text-zinc-500 mt-1">{t.hint}</div>}
          </button>
        ))}
      </div>

      <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 overflow-x-auto">
        <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium mb-4">Специалисты</h2>
        {stats.top.length === 0 ? (
          <div className="text-center py-6 text-zinc-500 text-xs uppercase tracking-widest">Заявок пока нет</div>
        ) : (
          <table className="m-cards w-full text-left text-sm">
            <thead className="text-[10px] uppercase tracking-widest text-zinc-500 border-b border-zinc-800">
              <tr>
                <th className="pb-3 pr-3 font-medium">Специалист</th>
                <th className="pb-3 pr-3 font-medium">Заявок</th>
                <th className="pb-3 pr-3 font-medium">Выполнено</th>
                <th className="pb-3 pr-3 font-medium">Зависло</th>
                <th className="pb-3 pr-3 font-medium">Комиссия получена</th>
                <th className="pb-3 font-medium">Должен</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
              {stats.top.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => onShowSpecialist(s.id)}
                  className="hover:bg-zinc-800/30 cursor-pointer transition"
                >
                  <td data-full="" className="py-3 pr-3 text-amber-100">{specialistName(s.id)}</td>
                  <td data-label="Заявок" className="py-3 pr-3">{s.total}</td>
                  <td data-label="Выполнено" className="py-3 pr-3">{s.done}</td>
                  <td data-label="Зависло" className={`py-3 pr-3 ${s.stuck ? 'text-red-400' : ''}`}>{s.stuck}</td>
                  <td data-label="Комиссия получена" className="py-3 pr-3 text-emerald-400">{money(s.received)}</td>
                  <td data-label="Должен" className={`py-3 ${s.owed ? 'text-violet-300' : ''}`}>{money(s.owed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

// ---------- Карточка заявки ----------

function RequestPanel({
  request: r,
  crm,
  specialist,
  problems,
  onClose,
  onStatus,
  onSaveCrm,
  onReminded,
}: {
  request: CrmRequest
  crm?: CrmData
  specialist?: Person
  problems: string[]
  onClose: () => void
  onStatus: (status: string) => Promise<boolean>
  onSaveCrm: (patch: Partial<CrmData>) => Promise<boolean>
  onReminded: (at: string) => void
}) {
  const initialAmount = crm?.deal_amount ?? r.deal_amount
  const [amount, setAmount] = useState(initialAmount != null ? String(initialAmount) : '')
  const [percent, setPercent] = useState(
    crm?.commission_percent != null ? String(crm.commission_percent) : String(r.own_client ? 0 : DEFAULT_PERCENT)
  )
  const [paid, setPaid] = useState(Boolean(crm?.commission_paid))
  const [note, setNote] = useState(crm?.admin_note || '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [remindTarget, setRemindTarget] = useState<'specialist' | 'client'>('specialist')
  const [remindText, setRemindText] = useState(() => reminderTemplate(r, problems))
  const [reminding, setReminding] = useState(false)
  const [remindResult, setRemindResult] = useState('')

  const amountNum = Number(amount.replace(',', '.').replace(/\s/g, ''))
  const percentNum = Number(percent.replace(',', '.'))
  const discount = discountOf(r)
  const fee =
    amountNum > 0 && percentNum >= 0 ? Math.round(Math.max(amountNum - discount, 0) * percentNum) / 100 : 0

  const save = async () => {
    setSaving(true)
    setSaved(false)
    const ok = await onSaveCrm({
      deal_amount: amountNum > 0 ? amountNum : null,
      commission_percent: percent.trim() ? percentNum : null,
      commission_paid: paid,
      commission_paid_at: paid ? crm?.commission_paid_at || new Date().toISOString() : null,
      admin_note: note.trim() || null,
    })
    setSaving(false)
    if (ok) setSaved(true)
  }

  const remind = async () => {
    setReminding(true)
    setRemindResult('')
    try {
      const res = await fetch('/api/admin/remind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: r.id, target: remindTarget, text: remindText }),
      })
      const json = await res.json().catch(() => ({}))
      if (json.sent) {
        setRemindResult('✓ Отправлено в Telegram')
        onReminded(new Date().toISOString())
      } else if (json.reason === 'not_linked') {
        setRemindResult(
          remindTarget === 'specialist'
            ? 'Специалист не подключил Telegram. Свяжитесь с ним по телефону или в чате.'
            : `Клиент не подключил Telegram. Телефон: ${r.client_phone}`
        )
      } else if (json.reason === 'no_recipient') {
        setRemindResult(`Гостевая заявка без аккаунта на сайте. Свяжитесь по контакту: ${r.client_phone}`)
      } else if (json.reason === 'not_configured') {
        setRemindResult('Telegram-бот не настроен на сервере.')
      } else {
        setRemindResult('Не удалось отправить. Попробуйте позже.')
      }
    } catch {
      setRemindResult('Не удалось отправить. Проверьте интернет.')
    }
    setReminding(false)
  }

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-lg h-full overflow-y-auto bg-zinc-950 border-l border-zinc-800 p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg text-amber-100">{r.client_name}</h3>
              {isTurnkeyRequest(r, crm) && (
                <span className="text-[10px] uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40">
                  🔑 Под ключ
                </span>
              )}
            </div>
            <div className="text-sm font-mono text-emerald-400">{r.client_phone}</div>
          </div>
          <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-300 text-xl px-2">
            <Icon name="x" className="az-ii" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <Info label="Специалист" value={specialist?.full_name || 'Без имени'} />
          <Info label="Категория" value={specialist?.category || '—'} />
          <Info label="Дата события" value={r.event_date ? fmtDate(r.event_date) : '—'} />
          <Info label="Город" value={r.city || '—'} />
          <Info label="Бюджет клиента" value={r.budget || '—'} />
          <Info label="Цена специалиста" value={r.offered_price || '—'} />
          <Info label="Создана" value={new Date(r.created_at).toLocaleString('ru-RU')} />
          <Info label="Изменена" value={r.updated_at ? new Date(r.updated_at).toLocaleString('ru-RU') : '—'} />
        </div>
        {r.message && <p className="text-xs text-zinc-400 italic">«{r.message}»</p>}

        {r.status === 'rejected' && r.reject_reason && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-300">
            Причина отказа: <span className="text-amber-200">{r.reject_reason}</span>
          </div>
        )}
        {r.status === 'review' && (r.proposed_date || r.proposed_price) && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-sky-200 space-y-1">
            <div>Специалист предложил клиенту:</div>
            {r.proposed_date && <div>Дата: {fmtDate(r.proposed_date)}</div>}
            {r.proposed_price && <div>Цена: {r.proposed_price}</div>}
            {r.proposal_note && <div className="italic text-zinc-400">«{r.proposal_note}»</div>}
          </div>
        )}

        {problems.length > 0 && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300 space-y-1">
            {problems.map((p) => (
              <div key={p}>⚠ {p}</div>
            ))}
          </div>
        )}

        {/* Статус */}
        <div className="space-y-2">
          <div className="text-[10px] uppercase tracking-widest text-zinc-500">Статус заявки</div>
          <select
            value={r.status || 'new'}
            onChange={(e) => onStatus(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200"
          >
            {['new', 'accepted', 'awaiting_payment', 'paid', 'completed', 'cancelled', 'rejected'].map((s) => (
              <option key={s} value={s}>
                {REQUEST_STATUS_LABELS[s]}
              </option>
            ))}
            {r.status && !REQUEST_STATUS_LABELS[r.status] && <option value={r.status}>{r.status}</option>}
          </select>
          <p className="text-[11px] text-zinc-600">Смена статуса здесь не отправляет уведомлений.</p>
        </div>

        {/* Комиссия и заметка */}
        <div className="space-y-3 rounded-2xl border border-zinc-800 p-4">
          <div className="text-[10px] uppercase tracking-widest text-zinc-500">Комиссия</div>
          {r.client_check && (
            <p className={`text-xs ${r.client_check.happened ? 'text-sky-300' : 'text-zinc-400'}`}>
              {r.client_check.happened
                ? `🗣 Клиент подтвердил: мероприятие состоялось${r.client_check.amount != null ? `, сумма ${money(r.client_check.amount)} €` : ''}.`
                : '🗣 Клиент ответил: мероприятие не состоялось.'}
            </p>
          )}
          {r.own_client && (
            <p className="text-xs text-emerald-300">
              <Icon name="friends" className="az-ii" /> Свой клиент специалиста: зарегистрировался по его ссылке, комиссия 0%.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-zinc-400 space-y-1">
              <span>
                {discount > 0 ? 'Сумма сделки (до скидки)' : 'Сумма сделки'}
                {r.deal_amount != null && crm?.deal_amount == null ? ' (от специалиста)' : ''}
              </span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="например 1500"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200 focus:border-amber-500 outline-none"
              />
            </label>
            <label className="text-xs text-zinc-400 space-y-1">
              <span>Ваш процент</span>
              <input
                inputMode="decimal"
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200 focus:border-amber-500 outline-none"
              />
            </label>
          </div>
          {discount > 0 && (
            <div className="text-[11px] text-amber-300">
              <Icon name="coin" className="az-ii" /> Клиент списал {money(discount)} баллов (скидку оплачивает специалист). Комиссия считается от{' '}
              {amountNum > 0 ? `${money(Math.max(amountNum - discount, 0))} €` : 'суммы после скидки'}.
            </div>
          )}
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-400">
              К получению: <span className="text-emerald-400">{money(fee)}</span>
            </span>
            <label className="flex items-center gap-2 text-zinc-300">
              <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
              Оплачено
            </label>
          </div>
          {crm?.commission_paid_at && paid && (
            <div className="text-[11px] text-zinc-500">Отмечено оплаченным: {fmtDate(crm.commission_paid_at)}</div>
          )}

          <div className="text-[10px] uppercase tracking-widest text-zinc-500 pt-2">Заметка (видна только вам)</div>
          <textarea
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Например: обещал оплатить до пятницы"
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200 focus:border-amber-500 outline-none"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-xl transition disabled:opacity-60"
            >
              {saving ? 'Сохранение…' : 'Сохранить'}
            </button>
            {saved && <span className="text-xs text-emerald-400"><Icon name="check" className="az-ii" /> Сохранено</span>}
          </div>
        </div>

        {/* Напоминание */}
        <div className="space-y-3 rounded-2xl border border-zinc-800 p-4">
          <div className="flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-widest text-zinc-500">Напомнить в Telegram</div>
            {crm?.last_reminded_at && (
              <div className="text-[11px] text-zinc-500">
                Последний раз: {new Date(crm.last_reminded_at).toLocaleString('ru-RU')}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            {(
              [
                ['specialist', 'Специалисту'],
                ['client', r.client_id ? 'Клиенту' : 'Клиенту (гость)'],
              ] as ['specialist' | 'client', string][]
            ).map(([id, title]) => (
              <button
                key={id}
                type="button"
                disabled={id === 'client' && !r.client_id}
                onClick={() => setRemindTarget(id)}
                className={`px-3 py-1.5 rounded-xl text-xs border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                  remindTarget === id
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                }`}
              >
                {title}
              </button>
            ))}
          </div>
          <textarea
            rows={4}
            value={remindText}
            onChange={(e) => setRemindText(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200 focus:border-amber-500 outline-none"
          />
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={remind}
              disabled={reminding || !remindText.trim()}
              className="px-5 py-2 bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 font-bold text-xs uppercase tracking-wider rounded-xl transition disabled:opacity-60"
            >
              {reminding ? 'Отправка…' : '📨 Отправить'}
            </button>
            {remindResult && <span className="text-xs text-zinc-400">{remindResult}</span>}
          </div>
        </div>
      </div>
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl px-3 py-2">
      <div className="text-[10px] uppercase tracking-widest text-zinc-500">{label}</div>
      <div className="text-zinc-200 mt-0.5 break-words">{value}</div>
    </div>
  )
}
