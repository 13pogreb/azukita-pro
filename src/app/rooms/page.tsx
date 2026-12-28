'use client'

// Комнаты праздников: список моих комнат, а у специалиста ещё и форма «Открыть комнату».
// Из заявки: /rooms?request=<id> — данные заявки подставляются сами. SQL: supabase/event-rooms.sql
import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loading, useRequireUser } from '@/components/club/ui'
import { btnGhost, btnPrimary, cardCls, inputCls, labelCls, sectionTitle } from '@/components/planner/ui'
import { getSupabase } from '@/lib/useCurrentUser'
import {
  ROOM_SQL_HINT,
  daysUntil,
  formatRoomDate,
  pluralDays,
  roomError,
  roomProgress,
  templateDue,
  templateFor,
  type EventRoom,
  type RoomItem,
} from '@/lib/eventRooms'
import Icon from '@/components/ui/Icon'

type Card = EventRoom & { progress: ReturnType<typeof roomProgress> }

function RoomsContent() {
  const { loading, user } = useRequireUser()
  const params = useSearchParams()
  const requestId = params.get('request')
  const [rooms, setRooms] = useState<Card[] | null>(null)
  const [problem, setProblem] = useState('')
  const [showForm, setShowForm] = useState(Boolean(requestId))

  useEffect(() => {
    if (!user) return
    const load = async () => {
      const supabase = getSupabase()
      const { data, error } = await supabase
        .from('event_rooms')
        .select('*')
        .order('event_date', { ascending: true, nullsFirst: false })
      if (error) {
        setProblem(ROOM_SQL_HINT)
        return
      }
      const list = (data || []) as EventRoom[]
      // По этой заявке комната уже есть — открываем её
      const existing = requestId && list.find((r) => r.request_id === requestId)
      if (existing) {
        window.location.replace(`/rooms/${existing.id}`)
        return
      }
      const ids = list.map((r) => r.id)
      const { data: its } = ids.length
        ? await supabase.from('event_room_items').select('room_id, client_ok_at, spec_ok_at').in('room_id', ids)
        : { data: [] }
      const byRoom = new Map<string, RoomItem[]>()
      for (const it of (its || []) as RoomItem[]) byRoom.set(it.room_id, [...(byRoom.get(it.room_id) || []), it])
      setRooms(list.map((r) => ({ ...r, progress: roomProgress(byRoom.get(r.id) || []) })))
    }
    void load()
  }, [user, requestId])

  if (loading || !user) return <Loading />
  const isSpec = user.role === 'specialist'
  const upcoming = (rooms || []).filter((r) => (daysUntil(r.event_date) ?? 0) >= 0)
  const past = (rooms || []).filter((r) => (daysUntil(r.event_date) ?? 0) < 0)

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="border-b border-zinc-800 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className={sectionTitle}>Общий кабинет клиента и специалистов</div>
            <h1 className="text-2xl md:text-3xl font-light text-amber-100 mt-1"><Icon name="spark" className="az-ii" /> Комнаты праздников</h1>
            <p className="text-sm text-zinc-400 mt-1">
              Договорённости с галочками обеих сторон, сроки и напоминания в Telegram. Всё по празднику в одном месте.
            </p>
          </div>
          {isSpec && !showForm && (
            <button type="button" onClick={() => setShowForm(true)} className={btnPrimary}>
              + Открыть комнату
            </button>
          )}
        </div>

        {problem && <div className={`${cardCls} p-5 text-sm text-zinc-300`}>{problem}</div>}

        {isSpec && showForm && !problem && (
          <CreateRoom userId={user.id} requestId={requestId} onCancel={() => setShowForm(false)} />
        )}

        {rooms && rooms.length === 0 && !showForm && (
          <div className={`${cardCls} p-6 text-sm text-zinc-400 leading-relaxed`}>
            {isSpec
              ? 'Откройте комнату для своего клиента: отправьте ему ссылку, и вы вместе будете отмечать договорённости. Если клиент ещё не на сайте, он зарегистрируется по этой ссылке и станет вашим клиентом без комиссии.'
              : 'Здесь появятся комнаты ваших праздников. Специалист пришлёт вам ссылку-приглашение.'}
          </div>
        )}

        {upcoming.length > 0 && <RoomList title="Впереди" rooms={upcoming} />}
        {past.length > 0 && <RoomList title="Прошедшие" rooms={past} />}
        {!rooms && !problem && <Loading />}
      </div>
    </main>
  )
}

function RoomList({ title, rooms }: { title: string; rooms: Card[] }) {
  return (
    <section className="space-y-3">
      <div className={sectionTitle}>{title}</div>
      <div className="grid md:grid-cols-2 gap-4">
        {rooms.map((r) => {
          const left = daysUntil(r.event_date)
          return (
            <Link key={r.id} href={`/rooms/${r.id}`} className={`${cardCls} p-5 hover:border-amber-500/40 transition block`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-lg text-zinc-100 truncate">{r.title}</div>
                  <div className="text-xs text-zinc-500 mt-1">
                    {[r.event_date ? formatRoomDate(r.event_date, true) : 'Дата не указана', r.city].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {left !== null && left >= 0 && (
                  <div className="text-right shrink-0">
                    <div className="text-xl font-light text-amber-200">{left}</div>
                    <div className="text-[10px] uppercase tracking-widest text-zinc-500">{pluralDays(left)}</div>
                  </div>
                )}
              </div>
              <div className="mt-4 h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-amber-500 to-emerald-500" style={{ width: `${r.progress.percent}%` }} />
              </div>
              <div className="text-xs text-zinc-500 mt-2">
                Готово {r.progress.percent}% · {r.progress.done} из {r.progress.total}
                {!r.client_id && <span className="text-amber-300"> · клиент ещё не вошёл</span>}
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

type Draft = { title: string; days: number | null; on: boolean }

function CreateRoom({ userId, requestId, onCancel }: { userId: string; requestId: string | null; onCancel: () => void }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [city, setCity] = useState('')
  const [venue, setVenue] = useState('')
  const [guests, setGuests] = useState('')
  const [clientName, setClientName] = useState('')
  const [items, setItems] = useState<Draft[]>([])
  const [extra, setExtra] = useState('')
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const supabase = getSupabase()
      const { data: prof } = await supabase.from('profiles').select('category').eq('id', userId).maybeSingle()
      setItems(templateFor((prof as { category?: string | null } | null)?.category).map((t) => ({ ...t, on: true })))
      if (requestId) {
        const { data: req } = await supabase
          .from('requests')
          .select('client_name, event_date, city')
          .eq('id', requestId)
          .maybeSingle()
        const r = req as { client_name: string | null; event_date: string | null; city: string | null } | null
        if (r) {
          setClientName(r.client_name || '')
          setTitle(r.client_name ? `Праздник: ${r.client_name}` : '')
          setDate(r.event_date || '')
          setCity(r.city || '')
        }
      }
    }
    void load()
  }, [userId, requestId])

  const addExtra = () => {
    const t = extra.trim()
    if (!t) return
    setItems((l) => [...l, { title: t, days: null, on: true }])
    setExtra('')
  }

  const create = async () => {
    setBusy(true)
    setError('')
    const payload = items
      .filter((i) => i.on)
      .map((i) => ({ title: i.title, due_date: templateDue(date || null, i.days) }))
    const g = parseInt(guests, 10)
    const { data, error: e } = await getSupabase().rpc('create_event_room', {
      p_title: title,
      p_event_date: date || null,
      p_city: city || null,
      p_venue: venue || null,
      p_guests: Number.isFinite(g) ? g : null,
      p_client_name: clientName || null,
      p_request: requestId || null,
      p_items: payload,
    })
    if (e || !data) {
      setBusy(false)
      setError(roomError(e?.message))
      return
    }
    router.push(`/rooms/${data as string}`)
  }

  return (
    <section className={`${cardCls} p-5 md:p-7 space-y-5`}>
      <div>
        <div className={sectionTitle}>Новая комната</div>
        <p className="text-sm text-zinc-400 mt-1">
          {requestId
            ? 'Данные взяты из заявки, клиент сразу окажется в комнате.'
            : 'После создания вы получите ссылку для клиента.'}
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <label className="block md:col-span-2">
          <span className={labelCls}>Название праздника</span>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Свадьба Марии и Алекса" maxLength={120} />
        </label>
        <label className="block">
          <span className={labelCls}>Дата</span>
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="block">
          <span className={labelCls}>Имя клиента</span>
          <input className={inputCls} value={clientName} onChange={(e) => setClientName(e.target.value)} maxLength={120} />
        </label>
        <label className="block">
          <span className={labelCls}>Город</span>
          <input className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} maxLength={120} />
        </label>
        <label className="block">
          <span className={labelCls}>Площадка</span>
          <input className={inputCls} value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={200} />
        </label>
        <label className="block">
          <span className={labelCls}>Гостей</span>
          <input type="number" min={0} max={5000} className={inputCls} value={guests} onChange={(e) => setGuests(e.target.value)} />
        </label>
      </div>

      <div className="space-y-2">
        <div className={labelCls}>Стартовые договорённости (потом можно менять)</div>
        <div className="divide-y divide-zinc-800/70 rounded-2xl border border-zinc-800">
          {items.map((it, i) => (
            <label key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={it.on}
                onChange={() => setItems((l) => l.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))}
                className="accent-amber-500"
              />
              <span className={it.on ? 'text-zinc-200' : 'text-zinc-600 line-through'}>{it.title}</span>
              {date && it.days !== null && (
                <span className="ml-auto text-xs text-zinc-500 whitespace-nowrap">до {formatRoomDate(templateDue(date, it.days))}</span>
              )}
            </label>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            className={inputCls}
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addExtra())}
            placeholder="Свой пункт"
            maxLength={200}
          />
          <button type="button" onClick={addExtra} className={btnGhost}>
            Добавить
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy || !title.trim()} onClick={create} className={btnPrimary}>
          {busy ? 'Создаём…' : 'Открыть комнату'}
        </button>
        <button type="button" onClick={onCancel} className={btnGhost}>
          Отмена
        </button>
      </div>
    </section>
  )
}

export default function RoomsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <RoomsContent />
    </Suspense>
  )
}
