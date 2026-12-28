'use client'

// Админка → «Билеты AZUKITA»: свои мероприятия, типы билетов, гости, возвраты, фактуры.
// Все действия идут через /api/admin/tickets, где сервер заново проверяет администратора.
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import { uploadImage } from '@/lib/uploadImage'
import { EVENT_CATEGORIES, EVENT_CITIES, MODERATION_LABELS, eventPath, formatEventWhen, localDate, localTime, type ModerationStatus } from '@/lib/events'
import { DEFAULT_REFUND_POLICY, TICKET_STATUS_TEXT, euros, invoiceLabel, type OrderItem, type TicketEventFields, type TicketType } from '@/lib/tickets'
import Icon from '@/components/ui/Icon'

type AdminTicketEvent = TicketEventFields & {
  id: string
  slug: string
  title: string
  summary_ru: string | null
  category: string
  city: string | null
  venue_name: string | null
  address: string | null
  starts_at: string
  ends_at: string | null
  time_unknown: boolean
  image_url: string | null
  organizer_name: string | null
  moderation_status: ModerationStatus
  event_status: string
  cash_enabled?: boolean
  cash_deposit_cents?: number
}

interface Order {
  id: string
  token: string
  status: string
  items: OrderItem[]
  quantity: number
  guests: number
  amount_cents: number
  buyer_name: string | null
  email: string | null
  phone: string | null
  company_name: string | null
  invoice_series: string | null
  invoice_year: number | null
  invoice_number: number | null
  created_at: string
  pay_mode?: 'card' | 'cash'
  online_cents?: number | null
  cash_due_cents?: number
  cash_paid_at?: string | null
}

interface Ticket {
  order_id: string
  code: string
  checked_in_at: string | null
  seats: number
}

interface Form {
  title: string
  category: string
  city: string
  venue_name: string
  address: string
  start_date: string
  start_time: string
  end_date: string
  end_time: string
  summary_ru: string
  image_url: string
  organized_by_azukita: boolean
  tickets_enabled: boolean
  partner_name: string
  vat_rate: 10 | 21
  mode: 'always' | 'threshold'
  min_guests: string
  decision_at: string
  sales_open_at: string
  sales_close_at: string
  includes_text: string
  refund_policy: string
  cash_enabled: boolean
  cash_deposit: string
}

interface TypeRow {
  id?: string
  name: string
  description: string
  price: string
  capacity: string
  seats: string
  taken?: number
  active: boolean
}

const input =
  'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50'
const label = 'block text-[11px] uppercase tracking-wider text-zinc-500 mb-1'
const btn = 'px-4 py-2.5 rounded-full text-xs uppercase tracking-wider border transition disabled:opacity-40'

const localDT = (iso: string | null) => (iso ? `${localDate(iso)}T${localTime(iso)}` : '')

function emptyForm(): Form {
  return {
    title: '',
    category: 'parties',
    city: 'Torrevieja',
    venue_name: '',
    address: '',
    start_date: '',
    start_time: '21:00',
    end_date: '',
    end_time: '',
    summary_ru: '',
    image_url: '',
    organized_by_azukita: true,
    tickets_enabled: true,
    partner_name: '',
    vat_rate: 21,
    mode: 'always',
    min_guests: '',
    decision_at: '',
    sales_open_at: '',
    sales_close_at: '',
    includes_text: '',
    refund_policy: DEFAULT_REFUND_POLICY,
    cash_enabled: false,
    cash_deposit: '2',
  }
}

function toForm(e: AdminTicketEvent): Form {
  return {
    title: e.title,
    category: e.category,
    city: e.city || '',
    venue_name: e.venue_name || '',
    address: e.address || '',
    start_date: localDate(e.starts_at),
    start_time: e.time_unknown ? '' : localTime(e.starts_at),
    end_date: e.ends_at ? localDate(e.ends_at) : '',
    end_time: e.ends_at ? localTime(e.ends_at) : '',
    summary_ru: e.summary_ru || '',
    image_url: e.image_url || '',
    organized_by_azukita: e.organized_by_azukita,
    tickets_enabled: e.tickets_enabled,
    partner_name: e.partner_name || '',
    vat_rate: e.vat_rate,
    mode: e.min_guests ? 'threshold' : 'always',
    min_guests: e.min_guests ? String(e.min_guests) : '',
    decision_at: localDT(e.decision_at),
    sales_open_at: localDT(e.sales_open_at),
    sales_close_at: localDT(e.sales_close_at),
    includes_text: e.includes_text || '',
    refund_policy: e.refund_policy || DEFAULT_REFUND_POLICY,
    cash_enabled: Boolean(e.cash_enabled),
    cash_deposit: String((e.cash_deposit_cents ?? 200) / 100),
  }
}

async function api(body: Record<string, unknown>) {
  const res = await fetch('/api/admin/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(d.error || 'Ошибка')
  return d
}

export default function AdminTicketsPage() {
  const { loading, user } = useCurrentUser()
  const [events, setEvents] = useState<AdminTicketEvent[] | null>(null)
  const [openId, setOpenId] = useState<string | 'new' | null>(null)
  const [error, setError] = useState('')

  const loadList = useCallback(async () => {
    const res = await fetch('/api/admin/tickets', { cache: 'no-store' })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) setError(d.error === 'sql_missing' ? 'Сначала запустите supabase/tickets.sql в Supabase → SQL Editor.' : d.error || 'Ошибка')
    else setEvents(d.events || [])
  }, [])

  useEffect(() => {
    if (user?.is_admin) void Promise.resolve().then(loadList)
  }, [user?.is_admin, loadList])

  if (loading) return <main className="min-h-screen bg-zinc-950" />
  if (!user?.is_admin) return <main className="min-h-screen bg-zinc-950 text-zinc-400 p-10">Только для администратора.</main>

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 px-4 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <Link href="/admin" className="text-xs text-zinc-500">← Админ-панель</Link>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl font-light text-amber-300"><Icon name="ticket" className="az-ii" /> Билеты AZUKITA</h1>
            <p className="text-xs text-zinc-500 mt-1">Свои мероприятия: продажа через Stripe, QR-билеты, фактуры, сканер на входе.</p>
          </div>
          <button type="button" onClick={() => setOpenId('new')} className={`${btn} bg-amber-500 border-amber-500 text-zinc-950 font-bold`}>+ Новое мероприятие</button>
        </div>
        {error && <p className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

        {openId && (
          <Editor
            key={openId}
            id={openId === 'new' ? null : openId}
            onClose={() => setOpenId(null)}
            onSaved={(id) => {
              setOpenId(id)
              loadList()
            }}
          />
        )}

        {!openId && (
          <div className="space-y-2">
            {events === null && !error && <p className="text-xs text-zinc-500">Загрузка…</p>}
            {events?.length === 0 && <p className="text-sm text-zinc-400">Пока нет своих мероприятий. Нажмите «Новое мероприятие».</p>}
            {events?.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => setOpenId(e.id)}
                className="w-full text-left rounded-2xl border border-zinc-800 bg-zinc-900/50 hover:border-amber-500/50 p-4 flex items-center gap-4"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-zinc-100 truncate">{e.organized_by_azukita && '👑 '}{e.title}</p>
                  <p className="text-xs text-zinc-500">{formatEventWhen({ ...e, timezone: 'Europe/Madrid' })} · {MODERATION_LABELS[e.moderation_status]}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-amber-200">{e.tickets_sold} / {e.tickets_capacity || '—'} гостей</p>
                  <p className="text-zinc-500">{e.min_guests ? `порог ${e.min_guests} · ${e.tickets_status}` : e.tickets_enabled ? 'продажи вкл.' : 'без продаж'}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

function Editor({ id, onClose, onSaved }: { id: string | null; onClose: () => void; onSaved: (id: string) => void }) {
  const [form, setForm] = useState<Form>(emptyForm)
  const [ev, setEv] = useState<AdminTicketEvent | null>(null)
  const [types, setTypes] = useState<TypeRow[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    const res = await fetch('/api/admin/tickets?event=' + id, { cache: 'no-store' })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) return setMsg({ ok: false, text: d.error || 'Ошибка' })
    setEv(d.event)
    setForm(toForm(d.event))
    setTypes(
      ((d.types || []) as TicketType[]).map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description || '',
        price: String(t.price_cents / 100),
        capacity: String(t.capacity),
        seats: String(t.seats),
        taken: t.taken,
        active: t.active,
      }))
    )
    setOrders(d.orders || [])
    setTickets(d.tickets || [])
  }, [id])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  async function run(fn: () => Promise<string | void>) {
    setBusy(true)
    setMsg(null)
    try {
      const text = await fn()
      if (text) setMsg({ ok: true, text })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка' })
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    run(async () => {
      const f = form
      const patch: Record<string, unknown> = {
        title: f.title,
        category: f.category,
        city: f.city,
        venue_name: f.venue_name,
        address: f.address,
        start_date: f.start_date,
        start_time: f.start_time,
        end_date: f.end_date,
        end_time: f.end_time,
        summary_ru: f.summary_ru,
        image_url: f.image_url,
        organized_by_azukita: f.organized_by_azukita,
        tickets_enabled: f.tickets_enabled,
        partner_name: f.partner_name,
        vat_rate: f.vat_rate,
        min_guests: f.mode === 'threshold' ? f.min_guests : null,
        decision_at: f.mode === 'threshold' ? f.decision_at : null,
        sales_open_at: f.sales_open_at,
        sales_close_at: f.sales_close_at,
        includes_text: f.includes_text,
        refund_policy: f.refund_policy,
        cash_enabled: f.cash_enabled,
        cash_deposit: f.cash_deposit,
      }
      const d = await api({ action: 'save_event', id, patch })
      if (!id) onSaved(d.id)
      else await load()
      return id ? 'Сохранено' : undefined
    })

  async function upload(file: File) {
    await run(async () => {
      const db = getSupabase()
      const { data } = await db.auth.getUser()
      const url = await uploadImage(db, 'events', file, data.user?.id)
      set('image_url', url)
      return 'Картинка загружена. Не забудьте «Сохранить».'
    })
  }

  const saveTypes = () =>
    run(async () => {
      await api({ action: 'save_types', id, types })
      await load()
      return 'Билеты сохранены'
    })

  const publish = () =>
    run(async () => {
      const res = await fetch('/api/admin/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approve', ids: [id] }) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'Ошибка')
      await load()
      return d.queued ? 'Опубликовано на сайте и поставлено в Telegram-канал' : 'Опубликовано на сайте'
    })

  const paid = orders.filter((o) => o.status === 'paid' || o.status === 'authorized' || o.status === 'reserved')
  const revenue = orders.filter((o) => o.status === 'paid').reduce((s, o) => s + (o.online_cents ?? o.amount_cents), 0)
  const frozen = orders.filter((o) => o.status === 'authorized').reduce((s, o) => s + (o.online_cents ?? o.amount_cents), 0)
  const guests = paid.reduce((s, o) => s + o.guests, 0)
  const cashWaiting = paid.concat(orders.filter((o) => o.status === 'reserved')).filter((o) => o.cash_due_cents && !o.cash_paid_at).reduce((s, o) => s + (o.cash_due_cents || 0), 0)
  const cashGot = orders.filter((o) => o.cash_paid_at).reduce((s, o) => s + (o.cash_due_cents || 0), 0)
  const cameIn = tickets.filter((t) => t.checked_in_at).reduce((s, t) => s + t.seats, 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button type="button" onClick={onClose} className="text-xs text-zinc-400">← Все мероприятия</button>
        {ev && (
          <div className="flex gap-2 flex-wrap">
            <span className="px-3 py-1.5 rounded-full border border-zinc-700 text-[11px] text-zinc-300">{MODERATION_LABELS[ev.moderation_status]}</span>
            {ev.moderation_status !== 'approved' && (
              <button type="button" disabled={busy} onClick={publish} className={`${btn} border-emerald-500/60 text-emerald-300`}>Опубликовать</button>
            )}
            <a href={eventPath(ev.slug)} target="_blank" rel="noreferrer" className={`${btn} border-zinc-700 text-zinc-300`}>Открыть ↗</a>
          </div>
        )}
      </div>

      {msg && <p className={`rounded-2xl px-4 py-3 text-sm border ${msg.ok ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-red-500/40 bg-red-500/10 text-red-300'}`}>{msg.text}</p>}

      {ev && ev.tickets_enabled && (
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat title="Гостей" value={`${guests}${ev.tickets_capacity ? ` / ${ev.tickets_capacity}` : ''}`} />
          <Stat title="Оплачено онлайн" value={euros(revenue)} />
          <Stat title="Заморожено" value={euros(frozen)} />
          <Stat title="Пришли" value={String(cameIn)} />
          {(cashWaiting > 0 || cashGot > 0) && <Stat title="Наличные: получено" value={euros(cashGot)} />}
          {(cashWaiting > 0 || cashGot > 0) && <Stat title="Наличные: ждём" value={euros(cashWaiting)} />}
        </section>
      )}

      {ev && ev.tickets_enabled && (
        <div className="flex gap-2 flex-wrap">
          <Link href={`/admin/tickets/scan?event=${ev.id}`} className={`${btn} border-amber-500 text-amber-200`}><Icon name="photo" className="az-ii" /> Сканер входа</Link>
          <a href={`/api/admin/tickets?event=${ev.id}&csv=orders`} className={`${btn} border-zinc-700 text-zinc-300`}><Icon name="down" className="az-ii" /> Гости CSV</a>
          <a href={`/api/admin/tickets?event=${ev.id}&csv=invoices`} className={`${btn} border-zinc-700 text-zinc-300`}><Icon name="down" className="az-ii" /> Фактуры для gestor</a>
          {ev.min_guests && ev.tickets_status === 'on_sale' && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                confirm(`Решить сейчас? Если набралось ${ev.min_guests} гостей, деньги спишутся. Если нет, заморозки снимутся и мероприятие отменится.`) &&
                run(async () => {
                  const d = await api({ action: 'decide_now', id })
                  await load()
                  return d.result === 'confirmed' ? `Состоится: ${d.guests} гостей, деньги списаны` : d.result === 'failed' ? `Не набралось (${d.guests}), заморозки сняты` : 'Ничего не изменилось'
                })
              }
              className={`${btn} border-sky-500/60 text-sky-300`}
            >
              ⚖️ Решить сейчас
            </button>
          )}
          {ev.tickets_status !== 'cancelled' && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                confirm('Отменить мероприятие и вернуть деньги ВСЕМ покупателям? Это нельзя отменить.') &&
                run(async () => {
                  const d = await api({ action: 'cancel_event', id })
                  await load()
                  return `Отменено. Возвратов: ${d.done}${d.failed ? `, не удалось: ${d.failed}` : ''}`
                })
              }
              className={`${btn} border-red-500/60 text-red-300`}
            >
              Отменить мероприятие
            </button>
          )}
        </div>
      )}

      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
        <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">Мероприятие</h2>
        <div className="grid md:grid-cols-2 gap-3">
          <div className="md:col-span-2">
            <label className={label}>Название</label>
            <input className={input} value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Мафия-вечер в Торревьехе" />
          </div>
          <div>
            <label className={label}>Категория</label>
            <select className={input} value={form.category} onChange={(e) => set('category', e.target.value)}>
              {EVENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>)}
            </select>
          </div>
          <div>
            <label className={label}>Город</label>
            <select className={input} value={form.city} onChange={(e) => set('city', e.target.value)}>
              {EVENT_CITIES.map((c) => <option key={c.name} value={c.name}>{c.ru}</option>)}
            </select>
          </div>
          <div>
            <label className={label}>Место</label>
            <input className={input} value={form.venue_name} onChange={(e) => set('venue_name', e.target.value)} placeholder="Бар / ресторан / зал" />
          </div>
          <div>
            <label className={label}>Адрес</label>
            <input className={input} value={form.address} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={label}>Дата начала</label>
              <input type="date" className={input} value={form.start_date} onChange={(e) => set('start_date', e.target.value)} />
            </div>
            <div>
              <label className={label}>Время</label>
              <input type="time" className={input} value={form.start_time} onChange={(e) => set('start_time', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={label}>Дата конца</label>
              <input type="date" className={input} value={form.end_date} onChange={(e) => set('end_date', e.target.value)} />
            </div>
            <div>
              <label className={label}>Время</label>
              <input type="time" className={input} value={form.end_time} onChange={(e) => set('end_time', e.target.value)} />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className={label}>Описание</label>
            <textarea rows={5} className={input} value={form.summary_ru} onChange={(e) => set('summary_ru', e.target.value)} />
          </div>
          <div className="md:col-span-2 space-y-2">
            <label className={label}>Картинка</label>
            <div className="flex gap-3 items-center flex-wrap">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {form.image_url && <img src={form.image_url} alt="" className="h-20 rounded-xl" />}
              <label className={`${btn} border-zinc-700 text-zinc-300 cursor-pointer`}>
                Загрузить с телефона
                <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              </label>
              {form.image_url && <button type="button" onClick={() => set('image_url', '')} className="text-xs text-zinc-500">Убрать</button>}
            </div>
          </div>
        </div>

        <div className="border-t border-zinc-800 pt-4 space-y-4">
          <Toggle checked={form.organized_by_azukita} onChange={(v) => set('organized_by_azukita', v)} title="👑 Организует AZUKITA" hint="Золотой блок вверху афиши" />
          {form.organized_by_azukita && (
            <div>
              <label className={label}>Совместно с (необязательно)</label>
              <input className={input} value={form.partner_name} onChange={(e) => set('partner_name', e.target.value)} placeholder="Например, бар Luna" />
            </div>
          )}
          <Toggle checked={form.tickets_enabled} onChange={(v) => set('tickets_enabled', v)} title="🎟 Продаём билеты на сайте" hint="Оплата через Stripe, QR-билет, фактура" />
        </div>

        {form.tickets_enabled && (
          <div className="space-y-4">
            <div>
              <label className={label}>IVA в цене билета</label>
              <div className="flex gap-2 flex-wrap">
                <Choice active={form.vat_rate === 21} onClick={() => set('vat_rate', 21)} title="21%" hint="игры, мафия, лото, вечеринки" />
                <Choice active={form.vat_rate === 10} onClick={() => set('vat_rate', 10)} title="10%" hint="концерты, спектакли" />
              </div>
            </div>
            <div>
              <label className={label}>Когда состоится</label>
              <div className="flex gap-2 flex-wrap">
                <Choice active={form.mode === 'always'} onClick={() => set('mode', 'always')} title="В любом случае" hint="деньги списываются сразу" />
                <Choice active={form.mode === 'threshold'} onClick={() => set('mode', 'threshold')} title="От N гостей" hint="деньги замораживаются до набора" />
              </div>
            </div>
            {form.mode === 'threshold' && (
              <div className="grid md:grid-cols-2 gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4">
                <div>
                  <label className={label}>Минимум гостей</label>
                  <input type="number" min={2} className={input} value={form.min_guests} onChange={(e) => set('min_guests', e.target.value)} />
                </div>
                <div>
                  <label className={label}>Решение принимаем</label>
                  <input type="datetime-local" className={input} value={form.decision_at} onChange={(e) => set('decision_at', e.target.value)} />
                </div>
                <p className="md:col-span-2 text-xs text-zinc-400">
                  Банк держит заморозку не больше 7 дней. Поэтому продажи с порогом открываются максимум за 6 дней до решения.
                  Набралось раньше — деньги спишутся сразу. Не набралось к сроку — заморозки снимутся сами, гостям придёт сообщение.
                </p>
              </div>
            )}
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className={label}>Продажи открываются (пусто — сразу)</label>
                <input type="datetime-local" className={input} value={form.sales_open_at} onChange={(e) => set('sales_open_at', e.target.value)} />
              </div>
              <div>
                <label className={label}>Продажи закрываются (пусто — в начале)</label>
                <input type="datetime-local" className={input} value={form.sales_close_at} onChange={(e) => set('sales_close_at', e.target.value)} />
              </div>
            </div>
            <div className="space-y-3 rounded-2xl border border-zinc-800 p-4">
              <Toggle checked={form.cash_enabled} onChange={(v) => set('cash_enabled', v)} title="💶 Можно оплатить наличными на кассе" hint="Гость бронирует онлайн, остаток платит на входе" />
              {form.cash_enabled && (
                <div className="grid md:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className={label}>Депозит за гостя, € (0 — бесплатная бронь)</label>
                    <input type="number" min={0} max={50} step="0.5" className={input} value={form.cash_deposit} onChange={(e) => set('cash_deposit', e.target.value)} />
                  </div>
                  <p className="text-xs text-zinc-500">Депозит входит в цену билета и не возвращается при неявке. Бесплатная бронь только для вошедших на сайт, с именем и телефоном.</p>
                </div>
              )}
            </div>
            <div>
              <label className={label}>Что входит в билет</label>
              <textarea rows={2} className={input} value={form.includes_text} onChange={(e) => set('includes_text', e.target.value)} placeholder="Игра 3 часа, ведущий, приветственный напиток" />
            </div>
            <div>
              <label className={label}>Правила возврата</label>
              <textarea rows={2} className={input} value={form.refund_policy} onChange={(e) => set('refund_policy', e.target.value)} />
            </div>
          </div>
        )}

        <button type="button" disabled={busy} onClick={save} className={`${btn} bg-amber-500 border-amber-500 text-zinc-950 font-bold`}>
          {id ? 'Сохранить' : 'Создать мероприятие'}
        </button>
        {!id && <p className="text-xs text-zinc-500">После создания добавите типы билетов и нажмёте «Опубликовать».</p>}
      </section>

      {id && form.tickets_enabled && (
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-3">
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">Типы билетов</h2>
          {types.map((t, i) => (
            <div key={t.id || 'new' + i} className={`grid grid-cols-2 md:grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 items-end rounded-2xl border border-zinc-800 p-3 ${t.active ? '' : 'opacity-50'}`}>
              <div className="col-span-2 md:col-span-1">
                <label className={label}>Название</label>
                <input className={input} value={t.name} onChange={(e) => setTypes(types.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Стандарт" />
              </div>
              <div>
                <label className={label}>Цена € с IVA (0 — бесплатно)</label>
                <input type="number" min={0} step="0.5" className={input} value={t.price} onChange={(e) => setTypes(types.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} />
              </div>
              <div>
                <label className={label}>Сколько штук</label>
                <input type="number" min={1} className={input} value={t.capacity} onChange={(e) => setTypes(types.map((x, j) => (j === i ? { ...x, capacity: e.target.value } : x)))} />
              </div>
              <div>
                <label className={label}>Мест в билете</label>
                <input type="number" min={1} className={input} value={t.seats} onChange={(e) => setTypes(types.map((x, j) => (j === i ? { ...x, seats: e.target.value } : x)))} />
              </div>
              <div className="flex gap-2 items-center pb-2">
                {t.taken ? <span className="text-[11px] text-zinc-500">продано {t.taken}</span> : null}
                <button type="button" onClick={() => setTypes(types.map((x, j) => (j === i ? { ...x, active: !x.active } : x)))} className="text-[11px] text-zinc-400">
                  {t.active ? 'Скрыть' : 'Показать'}
                </button>
                {!t.taken && <button type="button" onClick={() => setTypes(types.filter((_, j) => j !== i))} className="text-[11px] text-red-400">Удалить</button>}
              </div>
              <div className="col-span-2 md:col-span-5">
                <input className={input} value={t.description} onChange={(e) => setTypes(types.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} placeholder="Описание (необязательно): например, «столик у сцены»" />
              </div>
            </div>
          ))}
          <div className="flex gap-2 flex-wrap">
            <button type="button" onClick={() => setTypes([...types, { name: '', description: '', price: '', capacity: '', seats: '1', active: true }])} className={`${btn} border-zinc-700 text-zinc-300`}>
              + Тип билета
            </button>
            <button type="button" disabled={busy} onClick={saveTypes} className={`${btn} bg-amber-500 border-amber-500 text-zinc-950 font-bold`}>Сохранить билеты</button>
          </div>
          <p className="text-xs text-zinc-500">Примеры: «Стандарт», «Ранняя птица», «Столик на 4» (мест в билете: 4). Цена указывается с IVA, как её видит гость. Цена 0 € означает бесплатную регистрацию: гость входит на сайт и получает QR, без оплаты и фактуры.</p>
        </section>
      )}

      {id && orders.length > 0 && (
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-3">
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">Заказы ({orders.length})</h2>
          {orders.map((o) => {
            const ts = tickets.filter((t) => t.order_id === o.id)
            const inv = invoiceLabel(o.invoice_series, o.invoice_year, o.invoice_number)
            return (
              <div key={o.id} className="rounded-2xl border border-zinc-800 p-3 flex gap-3 items-start flex-wrap">
                <div className="flex-1 min-w-[200px] text-sm">
                  <p className="text-zinc-100">{o.buyer_name || 'Без имени'} <span className="text-zinc-500 text-xs">{o.email} {o.phone}</span></p>
                  <p className="text-xs text-zinc-400">{o.items.map((i) => `${i.name} × ${i.qty}`).join(', ')} · {euros(o.amount_cents)} · {TICKET_STATUS_TEXT[o.status] || o.status}</p>
                  {o.pay_mode === 'cash' && (
                    <p className="text-xs text-amber-200">
                      💶 {o.online_cents ? `депозит ${euros(o.online_cents)}, ` : ''}на кассе {euros(o.cash_due_cents || 0)}{o.cash_paid_at ? ' — получено ✓' : ''}
                    </p>
                  )}
                  <p className="text-[11px] text-zinc-500">
                    {ts.map((t) => `${t.code}${t.checked_in_at ? ' ✓' : ''}`).join(' · ')}
                    {inv && <> · <a href={`/tickets/order/${o.token}/factura`} target="_blank" rel="noreferrer" className="underline">{inv}</a></>}
                    {o.company_name && <> · фактура на {o.company_name}</>}
                  </p>
                </div>
                {['paid', 'authorized', 'reserved'].includes(o.status) && o.cash_due_cents && !o.cash_paid_at ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api({ action: 'cash_paid', order: o.id })
                        await load()
                        return 'Наличные отмечены, фактура выдана'
                      })
                    }
                    className={`${btn} border-emerald-500/60 text-emerald-300`}
                  >
                    Получил {euros(o.cash_due_cents)}
                  </button>
                ) : null}
                {['paid', 'authorized', 'reserved'].includes(o.status) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      confirm(
                        o.status === 'reserved'
                          ? 'Отменить бронь и освободить места?'
                          : o.status === 'paid'
                            ? `Вернуть ${euros(o.online_cents ?? o.amount_cents)} на карту покупателю? Комиссия Stripe не возвращается.${o.cash_paid_at ? ' Наличные возвращайте сами.' : ''}`
                            : 'Снять заморозку с карты?'
                      ) &&
                      run(async () => {
                        await api({ action: 'refund_order', order: o.id })
                        await load()
                        return 'Готово'
                      })
                    }
                    className={`${btn} border-red-500/50 text-red-300`}
                  >
                    {o.status === 'reserved' ? 'Отменить бронь' : o.status === 'paid' ? 'Вернуть деньги' : 'Снять заморозку'}
                  </button>
                )}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}

function Stat({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
      <p className="text-[11px] uppercase tracking-wider text-zinc-500">{title}</p>
      <p className="text-xl text-amber-200 mt-1">{value}</p>
    </div>
  )
}

function Toggle({ checked, onChange, title, hint }: { checked: boolean; onChange: (v: boolean) => void; title: string; hint: string }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="w-5 h-5 accent-amber-500" />
      <span>
        <span className="text-sm text-zinc-100">{title}</span>
        <span className="block text-xs text-zinc-500">{hint}</span>
      </span>
    </label>
  )
}

function Choice({ active, onClick, title, hint }: { active: boolean; onClick: () => void; title: string; hint: string }) {
  return (
    <button type="button" onClick={onClick} className={`text-left rounded-2xl border px-4 py-3 ${active ? 'border-amber-400 bg-amber-400/10' : 'border-zinc-800 bg-zinc-950'}`}>
      <span className="block text-sm text-zinc-100">{title}</span>
      <span className="block text-[11px] text-zinc-500">{hint}</span>
    </button>
  )
}
