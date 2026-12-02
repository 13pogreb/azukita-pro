'use client'

import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { useEffect, useMemo, useState } from 'react'

// CRM специалиста: все клиенты (заявки с сайта + добавленные вручную)
// в трёх видах: таблица, доска и календарь.

type Stage = 'new' | 'confirmed' | 'prepaid' | 'done' | 'cancelled'
type View = 'table' | 'board' | 'calendar'

const STAGES: { id: Stage; label: string; dot: string }[] = [
  { id: 'new', label: 'Новая заявка', dot: 'bg-sky-400' },
  { id: 'confirmed', label: 'Подтверждено', dot: 'bg-amber-400' },
  { id: 'prepaid', label: 'Предоплата', dot: 'bg-violet-400' },
  { id: 'done', label: 'Выполнено', dot: 'bg-emerald-400' },
  { id: 'cancelled', label: 'Отменено', dot: 'bg-zinc-500' },
]
const stageLabel = (s: Stage) => STAGES.find((x) => x.id === s)?.label || s

interface CrmDbRow {
  id: string
  request_id: string | null
  client_name: string
  client_phone: string | null
  event_title: string | null
  event_at: string | null
  amount: number | null
  prepayment: number | null
  note: string | null
  stage: Stage
}

interface RequestDbRow {
  id: string
  client_name: string
  client_phone: string
  event_date: string | null
  service_id: string | null
  budget: string | null
  offered_price: string | null
  message: string | null
  status: string
  created_at: string
  loyalty_discount?: number | string | null
}

interface Row {
  key: string
  id: string | null // строка CRM; null — заявка с сайта, которую ещё не редактировали
  requestId: string | null
  source: 'site' | 'manual'
  name: string
  phone: string
  event: string
  date: Date | null
  amount: number | null
  prepayment: number | null
  discount: number // скидка баллами программы лояльности (списал клиент), €
  note: string
  stage: Stage
  waitingHours: number | null // сколько часов новая заявка ждёт ответа
}

interface FormState {
  key: string | null
  id: string | null
  requestId: string | null
  name: string
  phone: string
  event: string
  date: string
  time: string
  amount: string
  prepayment: string
  note: string
  stage: Stage
}

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
const MONTHS_GEN = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function requestStage(status: string): Stage {
  if (['accepted'].includes(status)) return 'confirmed'
  if (['awaiting_payment', 'paid'].includes(status)) return 'prepaid'
  if (status === 'completed') return 'done'
  if (['cancelled', 'rejected'].includes(status)) return 'cancelled'
  return 'new'
}

function parseMoney(s: string | null | undefined): number | null {
  if (!s) return null
  const m = s.replace(/\s/g, '').replace(',', '.').match(/\d+(\.\d+)?/)
  return m ? Number(m[0]) : null
}

const money = (n: number | null | undefined) =>
  n == null ? '—' : `${Math.round(n).toLocaleString('ru-RU')} €`

const pad = (n: number) => String(n).padStart(2, '0')
const hasTime = (d: Date) => d.getHours() !== 0 || d.getMinutes() !== 0
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

function fmtDate(d: Date | null) {
  if (!d) return '—'
  const base = `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`
  return hasTime(d) ? `${base} · ${pad(d.getHours())}:${pad(d.getMinutes())}` : base
}

function emptyForm(date?: Date): FormState {
  return {
    key: null,
    id: null,
    requestId: null,
    name: '',
    phone: '',
    event: '',
    date: date ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` : '',
    time: '',
    amount: '',
    prepayment: '',
    note: '',
    stage: 'confirmed',
  }
}

export default function SpecialistCrmPage() {
  const supabase = useMemo(
    () =>
      createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )

  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [isSpecialist, setIsSpecialist] = useState(true)
  const [tableMissing, setTableMissing] = useState(false)
  const [rows, setRows] = useState<Row[]>([])

  const [view, setView] = useState<View>('table')
  const [stageTab, setStageTab] = useState<Stage | 'all'>('all')
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState<'all' | 'site' | 'manual'>('all')
  // «Сегодня» берём только в браузере (Next.js не даёт брать текущее время при сборке)
  const [today, setToday] = useState<Date>(() => new Date(2000, 0, 1))
  const [month, setMonth] = useState<Date>(() => new Date(2000, 0, 1))

  const [form, setForm] = useState<FormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState<Stage | null>(null)

  // Запоминаем выбранный вид (таблица / доска / календарь)
  const changeView = (v: View) => {
    setView(v)
    try {
      localStorage.setItem('crm-view', v)
    } catch {}
  }

  const load = async (uid: string) => {
    const [crmRes, reqRes, svcRes] = await Promise.all([
      supabase.from('specialist_crm').select('*').eq('specialist_id', uid),
      supabase.from('requests').select('*').eq('specialist_id', uid).order('created_at', { ascending: false }),
      supabase.from('services').select('id, title').eq('specialist_id', uid),
    ])

    if (crmRes.error) {
      // Таблицу ещё не создали в Supabase
      setTableMissing(true)
    }
    const crm = (crmRes.data || []) as CrmDbRow[]
    const requests = (reqRes.data || []) as RequestDbRow[]
    const services: Record<string, string> = {}
    ;(svcRes.data || []).forEach((s: { id: string; title: string }) => (services[s.id] = s.title))
    const reqById: Record<string, RequestDbRow> = {}
    requests.forEach((r) => (reqById[r.id] = r))

    const now = Date.now()
    const waiting = (r: RequestDbRow | undefined, stage: Stage) =>
      r && stage === 'new' ? Math.floor((now - new Date(r.created_at).getTime()) / 3600000) : null

    const list: Row[] = crm.map((c) => {
      const req = c.request_id ? reqById[c.request_id] : undefined
      return {
        key: c.id,
        id: c.id,
        requestId: c.request_id,
        source: c.request_id ? 'site' : 'manual',
        name: c.client_name,
        phone: c.client_phone || '',
        event: c.event_title || '',
        date: c.event_at ? new Date(c.event_at) : null,
        amount: c.amount == null ? null : Number(c.amount),
        prepayment: c.prepayment == null ? null : Number(c.prepayment),
        discount: Number(req?.loyalty_discount || 0),
        note: c.note || '',
        stage: c.stage,
        waitingHours: waiting(req, c.stage),
      }
    })

    const linked = new Set(crm.map((c) => c.request_id).filter(Boolean))
    requests
      .filter((r) => !linked.has(r.id))
      .forEach((r) => {
        const stage = requestStage(r.status)
        let date: Date | null = null
        if (r.event_date) {
          const [y, m, d] = r.event_date.split('-').map(Number)
          date = new Date(y, m - 1, d)
        }
        list.push({
          key: `req-${r.id}`,
          id: null,
          requestId: r.id,
          source: 'site',
          name: r.client_name || 'Клиент с сайта',
          phone: r.client_phone || '',
          event: (r.service_id && services[r.service_id]) || 'Заявка с сайта',
          date,
          amount: parseMoney(r.offered_price) ?? parseMoney(r.budget),
          prepayment: null,
          discount: Number(r.loyalty_discount || 0),
          note: r.message || '',
          stage,
          waitingHours: waiting(r, stage),
        })
      })

    setRows(list)
  }

  useEffect(() => {
    ;(async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        window.location.href = '/auth'
        return
      }
      setUserId(user.id)
      const now = new Date()
      setToday(now)
      setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
      const { data: prof } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
      if (prof?.role !== 'specialist') {
        setIsSpecialist(false)
        setLoading(false)
        return
      }
      await load(user.id)
      try {
        const v = localStorage.getItem('crm-view')
        if (v === 'table' || v === 'board' || v === 'calendar') setView(v)
      } catch {}
      setLoading(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------- Сохранение ----------

  const toDb = (r: {
    requestId: string | null
    name: string
    phone: string
    event: string
    date: Date | null
    amount: number | null
    prepayment: number | null
    note: string
    stage: Stage
  }) => ({
    request_id: r.requestId,
    client_name: r.name.trim(),
    client_phone: r.phone.trim() || null,
    event_title: r.event.trim() || null,
    event_at: r.date ? r.date.toISOString() : null,
    amount: r.amount,
    prepayment: r.prepayment,
    note: r.note.trim() || null,
    stage: r.stage,
  })

  const saveRow = async (row: Row): Promise<boolean> => {
    if (!userId) return false
    setError(null)
    const payload = toDb(row)
    const res = row.id
      ? await supabase.from('specialist_crm').update(payload).eq('id', row.id)
      : await supabase.from('specialist_crm').insert({ ...payload, specialist_id: userId })
    if (res.error) {
      setError('Не получилось сохранить. Попробуйте ещё раз.')
      return false
    }
    await load(userId)
    return true
  }

  const changeStage = async (key: string, stage: Stage) => {
    const row = rows.find((r) => r.key === key)
    if (!row || row.stage === stage) return
    setRows((list) => list.map((r) => (r.key === key ? { ...r, stage } : r)))
    const ok = await saveRow({ ...row, stage })
    if (!ok) setRows((list) => list.map((r) => (r.key === key ? row : r)))
  }

  const openEdit = (row: Row) => {
    const d = row.date
    setForm({
      key: row.key,
      id: row.id,
      requestId: row.requestId,
      name: row.name,
      phone: row.phone,
      event: row.event,
      date: d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '',
      time: d && hasTime(d) ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '',
      amount: row.amount == null ? '' : String(row.amount),
      prepayment: row.prepayment == null ? '' : String(row.prepayment),
      note: row.note,
      stage: row.stage,
    })
  }

  const submitForm = async () => {
    if (!form) return
    if (!form.name.trim()) {
      setError('Укажите имя клиента')
      return
    }
    let date: Date | null = null
    if (form.date) {
      const [y, m, d] = form.date.split('-').map(Number)
      const [hh, mm] = form.time ? form.time.split(':').map(Number) : [0, 0]
      date = new Date(y, m - 1, d, hh, mm)
    }
    setSaving(true)
    const ok = await saveRow({
      key: form.key || '',
      id: form.id,
      requestId: form.requestId,
      source: form.requestId ? 'site' : 'manual',
      name: form.name,
      phone: form.phone,
      event: form.event,
      date,
      amount: parseMoney(form.amount),
      prepayment: parseMoney(form.prepayment),
      discount: 0, // не сохраняется: скидку баллами меняет только клиент в заявке
      note: form.note,
      stage: form.stage,
      waitingHours: null,
    })
    setSaving(false)
    if (ok) setForm(null)
  }

  const deleteForm = async () => {
    if (!form?.id || !userId) return
    if (!window.confirm('Удалить клиента из CRM?')) return
    setSaving(true)
    const { error: delError } = await supabase.from('specialist_crm').delete().eq('id', form.id)
    setSaving(false)
    if (delError) {
      setError('Не получилось удалить.')
      return
    }
    setForm(null)
    await load(userId)
  }

  // ---------- Подсчёты ----------

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false
      if (!q) return true
      return [r.name, r.phone, r.event, r.note].some((v) => v.toLowerCase().includes(q))
    })
  }, [rows, search, sourceFilter])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: filtered.length }
    STAGES.forEach((s) => (c[s.id] = filtered.filter((r) => r.stage === s.id).length))
    return c
  }, [filtered])

  const tableRows = useMemo(() => {
    const list = stageTab === 'all' ? filtered : filtered.filter((r) => r.stage === stageTab)
    // Сначала ближайшие события, без даты — в конце
    return [...list].sort((a, b) => {
      if (!a.date && !b.date) return 0
      if (!a.date) return 1
      if (!b.date) return -1
      return a.date.getTime() - b.date.getTime()
    })
  }, [filtered, stageTab])

  const stats = useMemo(() => {
    const now = today
    const active = rows.filter((r) => r.stage !== 'cancelled')
    const upcoming = active
      .filter((r) => r.stage !== 'done' && r.date && r.date.getTime() >= new Date(now.toDateString()).getTime())
      .sort((a, b) => a.date!.getTime() - b.date!.getTime())
    const thisMonth = active.filter(
      (r) => r.date && r.date.getMonth() === now.getMonth() && r.date.getFullYear() === now.getFullYear()
    )
    return {
      newCount: rows.filter((r) => r.stage === 'new').length,
      next: upcoming[0] || null,
      upcoming: upcoming.slice(0, 5),
      prepayments: active
        .filter((r) => r.stage !== 'done')
        .reduce((s, r) => s + (r.prepayment || 0), 0),
      monthSum: thisMonth.reduce((s, r) => s + (r.amount || 0), 0),
      longestWait: rows
        .filter((r) => r.waitingHours != null && r.waitingHours >= 24)
        .sort((a, b) => (b.waitingHours || 0) - (a.waitingHours || 0))[0],
    }
  }, [rows, today])

  const totals = useMemo(
    () => ({
      amount: tableRows.reduce((s, r) => s + (r.amount || 0), 0),
      prepayment: tableRows.reduce((s, r) => s + (r.prepayment || 0), 0),
      site: tableRows.filter((r) => r.source === 'site').length,
    }),
    [tableRows]
  )

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const lead = (first.getDay() + 6) % 7
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const cells: (Date | null)[] = Array(lead).fill(null)
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(month.getFullYear(), month.getMonth(), d))
    while (cells.length % 7) cells.push(null)
    return cells
  }, [month])

  // ---------- Отрисовка ----------

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка CRM...
      </div>
    )
  }

  if (!isSpecialist) {
    return (
      <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-6 md:p-12">
        <div className="max-w-xl mx-auto text-center space-y-6 pt-20">
          <h1 className="text-2xl font-light text-amber-100">CRM доступна специалистам</h1>
          <Link href="/dashboard" className="inline-block px-5 py-2.5 bg-zinc-900 border border-zinc-800 rounded-full text-xs uppercase tracking-wider text-zinc-300">
            В кабинет
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Шапка */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-5 gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-light tracking-wide text-amber-100">Мои клиенты</h1>
            <p className="text-xs text-zinc-400 uppercase tracking-widest mt-1">Кабинет специалиста · CRM</p>
          </div>
          <nav className="flex flex-wrap gap-2" aria-label="Кабинет">
            <Link href="/dashboard" className="px-4 py-2.5 rounded-full text-xs uppercase tracking-wider text-zinc-300 border border-zinc-800 hover:border-zinc-600 transition">
              Профиль
            </Link>
            <span className="px-4 py-2.5 rounded-full text-xs uppercase tracking-wider bg-amber-400 text-zinc-950">CRM</span>
            <Link href="/prokonkurs/my" className="px-4 py-2.5 rounded-full text-xs uppercase tracking-wider text-zinc-300 border border-zinc-800 hover:border-zinc-600 transition">
              ProKonkurs
            </Link>
            <Link href="/courses/my" className="px-4 py-2.5 rounded-full text-xs uppercase tracking-wider text-zinc-300 border border-zinc-800 hover:border-zinc-600 transition">
              Обучение
            </Link>
          </nav>
        </div>

        {tableMissing && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
            CRM ещё не включена в базе: администратору нужно один раз выполнить файл
            <code className="mx-1 text-amber-300">supabase/specialist-crm.sql</code>
            в Supabase. Пока видны только заявки с сайта, сохранять изменения нельзя.
          </div>
        )}
        {error && !form && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>
        )}

        {/* Цифры */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Новые заявки" value={String(stats.newCount)} />
          <Stat
            label="Ближайшее событие"
            value={stats.next ? `${stats.next.date!.getDate()} ${MONTHS_GEN[stats.next.date!.getMonth()]} · ${stats.next.name}` : '—'}
            small
          />
          <Stat label="Предоплаты получены" value={money(stats.prepayments)} />
          <Stat label={`Заработок: ${MONTHS[today.getMonth()]}`} value={money(stats.monthSum)} accent />
        </div>

        {stats.longestWait && (
          <button
            type="button"
            onClick={() => openEdit(stats.longestWait!)}
            className="text-left text-sm px-4 py-2.5 rounded-full bg-amber-950/60 border border-amber-500/30 text-amber-200 hover:border-amber-400 transition"
          >
            {stats.longestWait.name} ждёт ответа {stats.longestWait.waitingHours} ч
          </button>
        )}

        {/* Панель: добавить, поиск, фильтр, переключатель вида */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setError(null)
              setForm(emptyForm())
            }}
            disabled={tableMissing}
            className="flex items-center gap-2 px-5 min-h-11 rounded-full bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 text-sm font-medium transition"
          >
            <span className="text-lg leading-none">+</span> Добавить клиента
          </button>
          <label className="flex-[1_1_240px] flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-full px-4 min-h-11">
            <span className="sr-only">Поиск</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a1a1aa" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по имени, телефону, событию"
              className="flex-1 min-w-0 bg-transparent outline-none text-sm text-zinc-100 placeholder:text-zinc-500"
            />
          </label>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
            aria-label="Источник"
            className="min-h-11 px-4 rounded-full bg-zinc-900 border border-zinc-800 text-sm text-zinc-300 outline-none"
          >
            <option value="all">Все клиенты</option>
            <option value="site">С сайта</option>
            <option value="manual">Добавленные вручную</option>
          </select>
          <div className="flex rounded-full border border-zinc-800 bg-zinc-900 p-1" role="tablist" aria-label="Вид">
            {(
              [
                ['table', 'Таблица'],
                ['board', 'Доска'],
                ['calendar', 'Календарь'],
              ] as [View, string][]
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => changeView(v)}
                className={`px-4 py-2 rounded-full text-xs uppercase tracking-wider transition ${
                  view === v ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* ---------- Таблица ---------- */}
        {view === 'table' && (
          <>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Статусы">
              {([{ id: 'all', label: 'Все' }, ...STAGES] as { id: Stage | 'all'; label: string }[]).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStageTab(s.id)}
                  className={`px-4 py-2 rounded-xl text-sm border transition ${
                    stageTab === s.id
                      ? 'bg-amber-400 border-amber-400 text-zinc-950'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  {s.label} <span className="opacity-60 ml-1">{counts[s.id] || 0}</span>
                </button>
              ))}
            </div>

            <div className="bg-zinc-950 border border-zinc-800 rounded-3xl overflow-x-auto">
              <table className="m-cards w-full md:min-w-[920px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-zinc-400">
                    <th className="px-5 py-4 font-medium">Клиент</th>
                    <th className="px-3 py-4 font-medium">Телефон</th>
                    <th className="px-3 py-4 font-medium">Событие</th>
                    <th className="px-3 py-4 font-medium">Дата</th>
                    <th className="px-3 py-4 font-medium">Статус</th>
                    <th className="px-3 py-4 font-medium">Сумма</th>
                    <th className="px-3 py-4 font-medium">Предоплата</th>
                    <th className="px-5 py-4 font-medium">Заметка</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-5 py-10 text-center text-zinc-500">
                        Здесь пока пусто. Нажмите «Добавить клиента» или дождитесь заявок с сайта.
                      </td>
                    </tr>
                  )}
                  {tableRows.map((r) => (
                    <tr
                      key={r.key}
                      onClick={() => openEdit(r)}
                      className="border-t border-zinc-900 hover:bg-zinc-900/60 cursor-pointer"
                    >
                      <td data-full="" className="px-5 py-3.5">
                        <div className="font-medium">{r.name}</div>
                        <div className={`text-[11px] mt-0.5 ${r.source === 'site' ? 'text-amber-400' : 'text-zinc-500'}`}>
                          {r.source === 'site' ? 'с сайта' : 'добавлен вручную'}
                        </div>
                      </td>
                      <td data-label="Телефон" className="px-3 py-3.5 text-zinc-300 whitespace-nowrap">
                        {r.phone ? (
                          <a href={`tel:${r.phone}`} onClick={(e) => e.stopPropagation()} className="hover:text-amber-300">
                            {r.phone}
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td data-label="Событие" className="px-3 py-3.5">{r.event || '—'}</td>
                      <td data-label="Дата" className="px-3 py-3.5 text-zinc-300 whitespace-nowrap">{fmtDate(r.date)}</td>
                      <td data-label="Статус" className="px-3 py-3.5">
                        <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
                          <span className={`w-2 h-2 rounded-full ${STAGES.find((s) => s.id === r.stage)?.dot}`} />
                          {stageLabel(r.stage)}
                        </span>
                      </td>
                      <td data-label="Сумма" className="px-3 py-3.5 text-amber-100 whitespace-nowrap">
                        {money(r.amount)}
                        {r.discount > 0 && <div className="text-[11px] text-amber-300">💎 −{money(r.discount)} баллами</div>}
                      </td>
                      <td data-label="Предоплата" className="px-3 py-3.5">
                        {r.prepayment ? (
                          <span className="px-2.5 py-1 rounded-full text-xs bg-emerald-900/40 text-emerald-300">{money(r.prepayment)}</span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-xs bg-zinc-800 text-zinc-400">нет</span>
                        )}
                      </td>
                      <td data-label="Заметка" className="px-5 py-3.5 text-zinc-400 max-w-[220px] truncate">{r.note || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-wrap justify-between gap-2 px-5 py-4 border-t border-zinc-800 text-sm text-zinc-400">
                <span>
                  {tableRows.length} клиентов · {totals.site} с сайта, {tableRows.length - totals.site} добавлены вручную
                </span>
                <span>
                  Итого: <span className="text-amber-100 text-base ml-1">{money(totals.amount)}</span> · предоплаты{' '}
                  <span className="text-amber-100">{money(totals.prepayment)}</span>
                </span>
              </div>
            </div>
          </>
        )}

        {/* ---------- Доска ---------- */}
        {view === 'board' && (
          <div className="overflow-x-auto pb-2">
            <p className="text-xs text-zinc-500 mb-3">
              <span className="hidden md:inline">Перетащите карточку в другую колонку, чтобы сменить статус.</span>
              <span className="md:hidden">Листайте колонки вбок. Статус меняется прямо в карточке.</span>
            </p>
            <div className="grid grid-cols-[repeat(4,82vw)] md:grid-cols-4 gap-3 md:min-w-[1000px] snap-x snap-mandatory md:snap-none">
              {STAGES.filter((s) => s.id !== 'cancelled').map((stage) => {
                const cards = filtered.filter((r) => r.stage === stage.id)
                const sum = cards.reduce((s, r) => s + (r.amount || 0), 0)
                return (
                  <section
                    key={stage.id}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragOver(stage.id)
                    }}
                    onDragLeave={() => setDragOver((s) => (s === stage.id ? null : s))}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDragOver(null)
                      if (dragKey) changeStage(dragKey, stage.id)
                      setDragKey(null)
                    }}
                    className={`snap-start rounded-3xl border p-3 min-h-[240px] md:min-h-[480px] flex flex-col gap-2.5 transition ${
                      dragOver === stage.id ? 'border-amber-400 bg-amber-500/5' : 'border-zinc-800 bg-zinc-950'
                    }`}
                  >
                    <div className="flex items-center justify-between px-1.5 pb-1">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${stage.dot}`} />
                        <h2 className="text-xs uppercase tracking-wider font-medium text-zinc-200">{stage.label}</h2>
                        <span className="text-xs text-zinc-500">{cards.length}</span>
                      </div>
                      {sum > 0 && <span className="text-xs text-amber-100">{money(sum)}</span>}
                    </div>
                    {cards.map((r) => (
                      <article
                        key={r.key}
                        draggable={!tableMissing}
                        onDragStart={() => setDragKey(r.key)}
                        onDragEnd={() => setDragKey(null)}
                        onClick={() => openEdit(r)}
                        className={`bg-zinc-900 border border-zinc-800 hover:border-zinc-600 rounded-2xl p-3.5 space-y-2 cursor-pointer ${
                          dragKey === r.key ? 'opacity-40' : ''
                        }`}
                      >
                        <div className="flex justify-between gap-2 items-baseline">
                          <div className="font-medium">{r.name}</div>
                          <div className="text-sm text-amber-100 whitespace-nowrap">{money(r.amount)}</div>
                        </div>
                        {r.discount > 0 && (
                          <div className="text-[11px] text-amber-300">💎 Скидка баллами −{money(r.discount)}</div>
                        )}
                        {r.event && <div className="text-sm text-zinc-300">{r.event}</div>}
                        <div className="text-xs text-zinc-400">{fmtDate(r.date)}</div>
                        <div className="flex justify-between items-center pt-2 border-t border-zinc-800 text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded-full ${
                              r.source === 'site' ? 'bg-amber-400/10 text-amber-400' : 'bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {r.source === 'site' ? 'с сайта' : 'свой клиент'}
                          </span>
                          <span className="text-zinc-400">
                            {r.waitingHours != null && r.waitingHours >= 1
                              ? `ждёт ${r.waitingHours} ч`
                              : r.prepayment
                                ? `внесено ${money(r.prepayment)}`
                                : ''}
                          </span>
                        </div>
                        {!tableMissing && (
                          <select
                            value={r.stage}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => changeStage(r.key, e.target.value as Stage)}
                            aria-label="Сменить статус"
                            className="md:hidden w-full mt-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-zinc-200 focus:outline-none focus:border-amber-500/50"
                          >
                            {STAGES.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </article>
                    ))}
                  </section>
                )
              })}
            </div>
            {counts.cancelled > 0 && (
              <button type="button" onClick={() => { changeView('table'); setStageTab('cancelled') }} className="mt-3 text-xs text-zinc-500 hover:text-zinc-300">
                Отменённые: {counts.cancelled} — показать в таблице
              </button>
            )}
          </div>
        )}

        {/* ---------- Календарь ---------- */}
        {view === 'calendar' && (
          <div className="flex flex-wrap gap-5 items-start">
            <section className="flex-[999_1_560px] min-w-0 bg-zinc-950 border border-zinc-800 rounded-3xl p-4 md:p-5">
              <div className="flex items-center justify-between mb-4">
                <button
                  type="button"
                  aria-label="Предыдущий месяц"
                  onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                  className="w-11 h-11 rounded-full border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600"
                >
                  ‹
                </button>
                <h2 className="text-base tracking-wide capitalize">
                  {MONTHS[month.getMonth()]} {month.getFullYear()}
                </h2>
                <button
                  type="button"
                  aria-label="Следующий месяц"
                  onClick={() => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                  className="w-11 h-11 rounded-full border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600"
                >
                  ›
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1.5 text-[11px] uppercase tracking-wider text-zinc-400 text-center mb-1.5">
                {WEEKDAYS.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((day, i) => {
                  if (!day) return <div key={i} />
                  const events = filtered.filter((r) => r.date && r.stage !== 'cancelled' && sameDay(r.date, day))
                  const isToday = sameDay(day, today)
                  return (
                    <div
                      key={i}
                      onClick={() => {
                        if (tableMissing) return
                        setError(null)
                        setForm(emptyForm(day))
                      }}
                      className={`min-h-[76px] rounded-xl p-1.5 text-left cursor-pointer transition ${
                        events.length ? 'bg-amber-400/10 border border-amber-400/40' : 'bg-zinc-900 border border-transparent hover:border-zinc-700'
                      } ${isToday ? 'ring-1 ring-amber-400' : ''}`}
                    >
                      <div className={`text-xs ${isToday ? 'text-amber-300' : 'text-zinc-300'}`}>{day.getDate()}</div>
                      <div className="mt-1 space-y-1">
                        {events.slice(0, 2).map((r) => (
                          <button
                            key={r.key}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              openEdit(r)
                            }}
                            className={`block w-full truncate text-left text-[11px] leading-tight px-1.5 py-1 rounded-md ${
                              r.stage === 'new'
                                ? 'border border-dashed border-sky-400 text-sky-300'
                                : 'bg-amber-400 text-zinc-950'
                            }`}
                          >
                            {r.name}
                          </button>
                        ))}
                        {events.length > 2 && <div className="text-[10px] text-zinc-400 px-1">ещё {events.length - 2}</div>}
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="flex flex-wrap gap-4 mt-4 text-xs text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
                  Заказ
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm border border-dashed border-sky-400" />
                  Новая заявка
                </span>
                <span>Нажмите на день, чтобы добавить клиента на эту дату</span>
              </div>
            </section>

            <aside className="flex-[1_1_300px] space-y-4">
              <section className="bg-zinc-950 border border-zinc-800 rounded-3xl p-4">
                <h2 className="text-xs uppercase tracking-wider font-medium text-amber-400 mb-2">Ближайшие</h2>
                {stats.upcoming.length === 0 && <p className="text-sm text-zinc-500 py-2">Пока нет событий</p>}
                {stats.upcoming.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => openEdit(r)}
                    className="w-full flex gap-3 items-center py-2.5 border-t border-zinc-900 text-left hover:bg-zinc-900/50 rounded-lg"
                  >
                    <div className="w-11 text-center shrink-0">
                      <div className="text-xl font-light text-amber-100">{r.date!.getDate()}</div>
                      <div className="text-[10px] uppercase text-zinc-400">{MONTHS_GEN[r.date!.getMonth()]}</div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{r.name}</div>
                      <div className="text-xs text-zinc-400 truncate">
                        {r.event}
                        {hasTime(r.date!) ? ` · ${pad(r.date!.getHours())}:${pad(r.date!.getMinutes())}` : ''}
                      </div>
                    </div>
                    <div className="text-sm text-amber-100">{money(r.amount)}</div>
                  </button>
                ))}
              </section>
              <section className="grid grid-cols-2 gap-2.5">
                <Stat label={MONTHS[month.getMonth()]} value={money(
                  rows
                    .filter((r) => r.stage !== 'cancelled' && r.date && r.date.getMonth() === month.getMonth() && r.date.getFullYear() === month.getFullYear())
                    .reduce((s, r) => s + (r.amount || 0), 0)
                )} accent />
                <Stat label="Событий в месяце" value={String(
                  rows.filter((r) => r.stage !== 'cancelled' && r.date && r.date.getMonth() === month.getMonth() && r.date.getFullYear() === month.getFullYear()).length
                )} />
              </section>
            </aside>
          </div>
        )}
      </div>

      {/* ---------- Окно клиента ---------- */}
      {form && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end md:items-center justify-center p-0 md:p-6" onClick={() => !saving && setForm(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-lg max-h-[92vh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-t-3xl md:rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">
                {form.key ? 'Клиент' : 'Новый клиент'}
              </h2>
              {form.requestId && <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-400">заявка с сайта</span>}
            </div>
            <Field label="Имя клиента *">
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Телефон">
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} inputMode="tel" />
              </Field>
              <Field label="Событие">
                <input value={form.event} onChange={(e) => setForm({ ...form, event: e.target.value })} placeholder="Свадьба, корпоратив..." className={inputCls} />
              </Field>
              <Field label="Дата">
                <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Время">
                <input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Сумма, €">
                <input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} inputMode="decimal" className={inputCls} />
              </Field>
              <Field label="Предоплата, €">
                <input value={form.prepayment} onChange={(e) => setForm({ ...form, prepayment: e.target.value })} inputMode="decimal" className={inputCls} />
              </Field>
            </div>
            <Field label="Статус">
              <select value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as Stage })} className={inputCls}>
                {STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Заметка (видите только вы)">
              <textarea value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} rows={3} className={`${inputCls} resize-none`} />
            </Field>
            {error && <p className="text-sm text-red-400">{error}</p>}
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={submitForm}
                disabled={saving || tableMissing}
                className="flex-1 min-h-11 rounded-full bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 text-sm font-medium"
              >
                {saving ? 'Сохраняю...' : 'Сохранить'}
              </button>
              <button type="button" onClick={() => setForm(null)} disabled={saving} className="min-h-11 px-5 rounded-full border border-zinc-700 text-sm text-zinc-300">
                Отмена
              </button>
              {form.id && !form.requestId && (
                <button type="button" onClick={deleteForm} disabled={saving} className="min-h-11 px-5 rounded-full bg-red-500/10 border border-red-500/20 text-sm text-red-400">
                  Удалить
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

const inputCls =
  'w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none transition'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">{label}</span>
      {children}
    </label>
  )
}

function Stat({ label, value, accent, small }: { label: string; value: string; accent?: boolean; small?: boolean }) {
  return (
    <div className={`bg-zinc-900 border rounded-2xl p-4 ${accent ? 'border-amber-500/30' : 'border-zinc-800'}`}>
      <div className={`text-[11px] uppercase tracking-wider ${accent ? 'text-amber-400' : 'text-zinc-400'}`}>{label}</div>
      <div className={`mt-1.5 font-light truncate ${small ? 'text-base pt-1' : 'text-2xl'} ${accent ? 'text-amber-100' : ''}`}>{value}</div>
    </div>
  )
}
