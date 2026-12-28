'use client'

// Комната праздника: договорённости с двумя галочками, шкала готовности, сроки и журнал.
// Все изменения идут через функции базы, каждое пишется в журнал. SQL: supabase/event-rooms.sql
import Link from 'next/link'
import { Suspense, use, useCallback, useEffect, useState } from 'react'
import { Loading, useRequireUser } from '@/components/club/ui'
import { btnAmber, btnGhost, btnPrimary, cardCls, inputCls, labelCls, sectionTitle } from '@/components/planner/ui'
import { getSupabase } from '@/lib/useCurrentUser'
import RoomDocs, { RoomGallery } from '@/components/rooms/RoomDocs'
import { RoomChat, RoomTeam } from '@/components/rooms/RoomTeam'
import {
  LOG_LABELS,
  ROOM_BUCKET,
  ROOM_SQL_HINT,
  daysUntil,
  formatRoomDate,
  isOverdue,
  itemConfirmed,
  pluralDays,
  roomError,
  roomInviteLink,
  roomProgress,
  type EventRoom,
  type RoomItem,
  type RoomLog,
  type RoomPerson,
} from '@/lib/eventRooms'
import Icon from '@/components/ui/Icon'

type Data = { room: EventRoom; items: RoomItem[]; people: RoomPerson[]; log: RoomLog[] }

function RoomContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { loading, user } = useRequireUser()
  const [data, setData] = useState<Data | null>(null)
  const [problem, setProblem] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const supabase = getSupabase()
    const { data: room, error: e } = await supabase.from('event_rooms').select('*').eq('id', id).maybeSingle()
    if (e) {
      setProblem(ROOM_SQL_HINT)
      return
    }
    if (!room) {
      setProblem('Комната не найдена или у вас нет к ней доступа.')
      return
    }
    const [itemsRes, peopleRes, logRes] = await Promise.all([
      supabase.from('event_room_items').select('*').eq('room_id', id).order('sort').order('created_at'),
      supabase.rpc('event_room_people', { p_room: id }),
      supabase.from('event_room_log').select('id, actor_id, action, details, created_at').eq('room_id', id).order('created_at', { ascending: false }).limit(200),
    ])
    setData({
      room: room as EventRoom,
      items: (itemsRes.data || []) as RoomItem[],
      people: (peopleRes.data || []) as RoomPerson[],
      log: (logRes.data || []) as RoomLog[],
    })
  }, [id])

  useEffect(() => {
    if (user) void Promise.resolve().then(load)
  }, [user, load])

  // Любое действие: вызвать функцию базы и перечитать комнату
  const act = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    const { error: e } = await getSupabase().rpc(fn, args)
    if (e) setError(roomError(e.message))
    await load()
    setBusy(false)
    return !e
  }

  if (loading || !user) return <Loading />
  if (problem)
    return (
      <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10">
        <div className={`${cardCls} max-w-3xl mx-auto p-6 text-sm text-zinc-300 space-y-4`}>
          <p>{problem}</p>
          <Link href="/rooms" className={btnGhost}>
            Все комнаты
          </Link>
        </div>
      </main>
    )
  if (!data) return <Loading />

  const { room, items, people, log } = data
  const me = people.find((p) => p.user_id === user.id)
  const role = me?.role || null
  const isOwner = role === 'owner'
  const isClient = role === 'client'
  const owner = people.find((p) => p.role === 'owner')
  const progress = roomProgress(items)
  const left = daysUntil(room.event_date)
  const nameOf = (uid: string | null) => people.find((p) => p.user_id === uid)?.full_name || (uid ? 'участник' : 'система')
  const upcoming = items
    .filter((it) => it.due_date && !itemConfirmed(it))
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''))
  const next = upcoming[0]

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10">
      <div className="max-w-6xl mx-auto space-y-5">
        <div>
          <Link href="/rooms" className="text-xs text-zinc-500 hover:text-amber-200">
            ← Все комнаты
          </Link>
          <div className={`${sectionTitle} mt-3`}>Комната праздника</div>
          <h1 className="text-2xl md:text-3xl font-light text-amber-100 mt-1">{room.title}</h1>
          <p className="text-sm text-zinc-400 mt-1">
            {[
              room.event_date ? formatRoomDate(room.event_date, true) : 'Дата не указана',
              room.city,
              room.venue,
              room.guests ? `${room.guests} гостей` : '',
              owner?.full_name ? `открыл(а) ${owner.full_name}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        {/* Главные цифры */}
        <div className="grid grid-cols-2 gap-3 md:gap-5">
          <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-zinc-900/40 p-4 md:p-6">
            <div className={sectionTitle}>{left !== null && left < 0 ? 'Праздник прошёл' : 'До праздника'}</div>
            <div className="text-3xl md:text-4xl font-light text-amber-200 mt-1">
              {left === null ? '—' : left < 0 ? formatRoomDate(room.event_date) : left === 0 ? 'Сегодня!' : `${left} ${pluralDays(left)}`}
            </div>
            {next && (
              <div className="text-xs md:text-sm text-zinc-400 mt-2">
                Ближайший срок: {next.title.toLowerCase()}, {formatRoomDate(next.due_date)}
              </div>
            )}
          </div>
          <div className={`${cardCls} p-4 md:p-6`}>
            <div className={sectionTitle}>Готовность</div>
            <div className="text-3xl md:text-4xl font-light text-amber-200 mt-1">{progress.percent}%</div>
            <div className="mt-3 h-2.5 rounded-full bg-zinc-800 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all" style={{ width: `${progress.percent}%` }} />
            </div>
            <div className="text-xs text-zinc-500 mt-2">
              {progress.done} из {progress.total} подтверждены обеими сторонами
            </div>
          </div>
        </div>

        {isOwner && !room.client_id && <InviteBlock room={room} onReset={load} />}

        {error && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}

        <div className="grid lg:grid-cols-[1.6fr_1fr] gap-5 items-start">
          <Checklist
            items={items}
            userId={user.id}
            role={role}
            busy={busy}
            act={act}
            roomId={room.id}
            people={people}
            hasClient={Boolean(room.client_id)}
          />
          <div className="space-y-5">
            <Timeline room={room} items={upcoming} />
            <RoomDocs room={room} role={role} userId={user.id} onChanged={load} />
            <RoomTeam room={room} people={people} userId={user.id} role={role} onChanged={load} />
          </div>
        </div>

        <RoomChat room={room} people={people} userId={user.id} role={role} />

        {isClient && room.request_id && left !== null && left < 0 && (
          <section className="rounded-3xl border border-amber-500/40 bg-amber-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-amber-100">Как прошёл праздник?</div>
              <p className="text-sm text-zinc-400 mt-1">
                Подтвердите, что всё состоялось, и оставьте отзыв. Он появится в анкете специалиста с меткой «<Icon name="check" className="az-ii" /> Проверенный заказ».
              </p>
            </div>
            <Link href="/dashboard" className={btnPrimary}>
              Подтвердить
            </Link>
          </section>
        )}

        <RoomGallery room={room} role={role} onChanged={load} />

        {isOwner && <RoomSettings room={room} busy={busy} act={act} />}

        <details className={`${cardCls} p-5 group`}>
          <summary className="cursor-pointer list-none flex items-center justify-between">
            <span className={sectionTitle}>История изменений ({log.length})</span>
            <span className="text-xs text-zinc-500 group-open:hidden">показать</span>
          </summary>
          <p className="text-xs text-zinc-500 mt-3">
            Журнал нельзя изменить или удалить. Если возникнет спор, поддержка AZUKITA увидит, кто и когда что подтвердил.
          </p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {log.map((l) => (
              <li key={l.id} className="flex gap-3">
                <span className="text-xs text-zinc-600 font-mono whitespace-nowrap pt-0.5">
                  {new Date(l.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="text-zinc-300">
                  <span className="text-zinc-100">{nameOf(l.actor_id)}</span> {LOG_LABELS[l.action] || l.action}
                  {l.details && <span className="text-zinc-500">: {l.details}</span>}
                </span>
              </li>
            ))}
          </ul>
        </details>

        {isClient && (
          <p className="text-xs text-zinc-600 text-center">
            Подключите Telegram в профиле, чтобы получать напоминания о сроках и о празднике.
          </p>
        )}
      </div>
    </main>
  )
}

type Act = (fn: string, args: Record<string, unknown>) => Promise<boolean>

function Tick({ on, mine, onClick, label }: { on: boolean; mine: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      disabled={!mine}
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={on}
      className={`w-7 h-7 rounded-lg border flex items-center justify-center text-sm transition ${
        on ? 'bg-emerald-900/60 border-emerald-500 text-emerald-300' : 'border-zinc-700 text-transparent'
      } ${mine ? 'hover:border-amber-400 cursor-pointer' : 'cursor-default opacity-80'}`}
    >
      <Icon name="check" className="az-ii" />
    </button>
  )
}

function Checklist({
  items,
  userId,
  role,
  busy,
  act,
  roomId,
  people,
  hasClient,
}: {
  items: RoomItem[]
  userId: string
  role: string | null
  busy: boolean
  act: Act
  roomId: string
  people: RoomPerson[]
  hasClient: boolean
}) {
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDue, setEditDue] = useState('')
  const [editAssignee, setEditAssignee] = useState('')
  const specialists = people.filter((p) => p.role !== 'client')
  const multi = specialists.length > 1
  const nameOf = (id: string | null) => specialists.find((p) => p.user_id === id)?.full_name || ''

  const isClient = role === 'client'
  const canSpecTick = (it: RoomItem) => role === 'owner' || (role === 'specialist' && it.assignee_id === userId)
  const canEdit = (it: RoomItem) => role === 'owner' || it.created_by === userId

  const add = async () => {
    if (!title.trim()) return
    if (await act('event_room_add_item', { p_room: roomId, p_title: title, p_due: due || null })) {
      setTitle('')
      setDue('')
    }
  }

  return (
    <section className={`${cardCls} p-5 md:p-6`}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] uppercase tracking-[0.2em] text-amber-400">Договорённости</div>
        <div className="flex gap-1 md:gap-4 text-[10px] uppercase tracking-wider text-zinc-500">
          <span className="w-14 text-center">{isClient ? 'Я' : 'Клиент'}</span>
          <span className="w-14 text-center">{isClient ? 'Спец.' : 'Я'}</span>
        </div>
      </div>
      {!hasClient && (
        <p className="text-xs text-zinc-500 mt-2">Клиент сможет ставить свои галочки, когда войдёт по ссылке.</p>
      )}
      <ul className="mt-3 divide-y divide-zinc-800/70">
        {items.map((it) => {
          const late = isOverdue(it)
          if (editing === it.id)
            return (
              <li key={it.id} className="py-3 space-y-2">
                <input className={inputCls} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={200} />
                <div className="flex flex-wrap gap-2 items-center">
                  <input type="date" className={`${inputCls} !w-auto`} value={editDue} onChange={(e) => setEditDue(e.target.value)} />
                  {role === 'owner' && multi && (
                    <select
                      className={`${inputCls} !w-auto`}
                      value={editAssignee}
                      onChange={(e) => setEditAssignee(e.target.value)}
                      aria-label="Кто отвечает"
                    >
                      {specialists.map((p) => (
                        <option key={p.user_id} value={p.user_id}>
                          {p.full_name || 'Специалист'}
                          {p.title ? ` · ${p.title}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    className={btnAmber}
                    onClick={async () => {
                      let ok = await act('event_room_edit_item', { p_item: it.id, p_title: editTitle, p_due: editDue || null })
                      if (ok && role === 'owner' && editAssignee && editAssignee !== it.assignee_id)
                        ok = await act('event_room_assign_item', { p_item: it.id, p_assignee: editAssignee })
                      if (ok) setEditing(null)
                    }}
                  >
                    Сохранить
                  </button>
                  <button type="button" className={btnGhost} onClick={() => setEditing(null)}>
                    Отмена
                  </button>
                  {!itemConfirmed(it) && (
                    <button
                      type="button"
                      disabled={busy}
                      className="text-xs text-red-400 hover:text-red-300 ml-auto"
                      onClick={async () => {
                        if (window.confirm('Удалить пункт? Это попадёт в историю.') && (await act('event_room_delete_item', { p_item: it.id })))
                          setEditing(null)
                      }}
                    >
                      Удалить
                    </button>
                  )}
                </div>
                {(it.client_ok_at || it.spec_ok_at) && (
                  <p className="text-xs text-zinc-500">Если изменить текст, галочки снимутся и пункт нужно будет подтвердить заново.</p>
                )}
              </li>
            )
          return (
            <li key={it.id} className="py-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className={`text-sm ${itemConfirmed(it) ? 'text-zinc-400' : 'text-zinc-100'}`}>{it.title}</div>
                <div className={`text-xs mt-0.5 ${late ? 'text-red-400' : 'text-zinc-500'}`}>
                  {multi && nameOf(it.assignee_id) && <span className="text-zinc-400">{nameOf(it.assignee_id)} · </span>}
                  {it.due_date ? (late ? `срок ${formatRoomDate(it.due_date)} прошёл` : `до ${formatRoomDate(it.due_date)}`) : 'без срока'}
                  {canEdit(it) && (
                    <button
                      type="button"
                      className="ml-2 text-zinc-600 hover:text-amber-200"
                      onClick={() => {
                        setEditing(it.id)
                        setEditTitle(it.title)
                        setEditDue(it.due_date || '')
                        setEditAssignee(it.assignee_id || '')
                      }}
                    >
                      изменить
                    </button>
                  )}
                </div>
              </div>
              <div className="flex gap-1 md:gap-4 shrink-0 [&>*]:mx-[0.875rem]">
                <Tick
                  on={Boolean(it.client_ok_at)}
                  mine={isClient && !busy}
                  label={it.client_ok_at ? 'Клиент подтвердил' : 'Клиент ещё не подтвердил'}
                  onClick={() => act('event_room_tick', { p_item: it.id, p_done: !it.client_ok_at })}
                />
                <Tick
                  on={Boolean(it.spec_ok_at)}
                  mine={canSpecTick(it) && !busy}
                  label={it.spec_ok_at ? 'Специалист подтвердил' : 'Специалист ещё не подтвердил'}
                  onClick={() => act('event_room_tick', { p_item: it.id, p_done: !it.spec_ok_at })}
                />
              </div>
            </li>
          )
        })}
        {items.length === 0 && <li className="py-4 text-sm text-zinc-500">Пунктов пока нет. Добавьте первый.</li>}
      </ul>
      {role && (
        <div className="mt-4 pt-4 border-t border-zinc-800 space-y-2">
          <span className={labelCls}>Новый пункт</span>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              className={inputCls}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void add())}
              placeholder="Например: меню согласовано"
              maxLength={200}
            />
            <input type="date" className={`${inputCls} sm:!w-44`} value={due} onChange={(e) => setDue(e.target.value)} />
            <button type="button" disabled={busy || !title.trim()} onClick={add} className={btnPrimary}>
              Добавить
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function Timeline({ room, items }: { room: EventRoom; items: RoomItem[] }) {
  const rows = items.slice(0, 5)
  return (
    <section className={`${cardCls} p-5`}>
      <div className={`${sectionTitle} mb-3`}>Сроки</div>
      <ol className="relative border-l border-zinc-800 ml-1.5 space-y-3">
        {rows.map((it, i) => (
          <li key={it.id} className="pl-4 relative">
            <span
              className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ${
                isOverdue(it) ? 'bg-red-500' : i === 0 ? 'bg-amber-500' : 'bg-zinc-600'
              }`}
            />
            <div className="text-sm text-zinc-200">
              {formatRoomDate(it.due_date)} · {it.title}
            </div>
          </li>
        ))}
        {room.event_date && (
          <li className="pl-4 relative">
            <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <div className="text-sm text-emerald-200">{formatRoomDate(room.event_date)} · Праздник <Icon name="spark" className="az-ii" /></div>
          </li>
        )}
      </ol>
      {rows.length === 0 && !room.event_date && <p className="text-sm text-zinc-500">Сроков пока нет.</p>}
      <p className="text-xs text-zinc-600 mt-4">Напоминания в Telegram: за 30, 7 и 1 день до праздника и накануне каждого срока.</p>
    </section>
  )
}

function InviteBlock({ room, onReset }: { room: EventRoom; onReset: () => Promise<void> }) {
  const [copied, setCopied] = useState(false)
  const link = roomInviteLink(room.invite_token)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* ссылку видно в поле */
    }
  }
  const text = encodeURIComponent(`Я открыл(а) для нас комнату праздника «${room.title}» на AZUKITA: там наши договорённости и сроки. ${link}`)
  return (
    <section className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-5 md:p-6 space-y-3">
      <div className="text-[11px] uppercase tracking-[0.2em] text-emerald-300">Пригласите клиента</div>
      <p className="text-sm text-zinc-300">
        Отправьте клиенту ссылку. Если он ещё не на AZUKITA, то зарегистрируется по ней и станет вашим клиентом{' '}
        <span className="text-emerald-300">без комиссии</span>.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={`${inputCls} font-mono`} />
        <button type="button" onClick={copy} className="px-5 py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold rounded-2xl text-sm whitespace-nowrap">
          {copied ? 'Скопировано ✓' : 'Скопировать'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>
          WhatsApp
        </a>
        <a href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(room.title)}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>
          Telegram
        </a>
        <button
          type="button"
          className="text-zinc-500 hover:text-amber-200 ml-auto"
          onClick={async () => {
            if (!window.confirm('Сделать новую ссылку? Старая перестанет работать.')) return
            await getSupabase().rpc('reset_event_room_invite', { p_room: room.id })
            await onReset()
          }}
        >
          Новая ссылка
        </button>
      </div>
    </section>
  )
}

function RoomSettings({ room, busy, act }: { room: EventRoom; busy: boolean; act: Act }) {
  const [title, setTitle] = useState(room.title)
  const [date, setDate] = useState(room.event_date || '')
  const [city, setCity] = useState(room.city || '')
  const [venue, setVenue] = useState(room.venue || '')
  const [guests, setGuests] = useState(room.guests ? String(room.guests) : '')
  const [deleting, setDeleting] = useState(false)
  const [delError, setDelError] = useState('')
  const remove = async () => {
    const warn = room.client_id
      ? 'Удалить комнату со всеми договорённостями, документами и чатом? Клиент и команда тоже её больше не увидят. Это нельзя отменить.'
      : 'Удалить комнату со всеми договорённостями и документами? Это нельзя отменить.'
    if (!window.confirm(warn)) return
    setDeleting(true)
    setDelError('')
    const supabase = getSupabase()
    const { data, error } = await supabase.rpc('delete_event_room', { p_room: room.id })
    if (error) {
      setDeleting(false)
      setDelError(error.message.includes('NOT_OWNER') ? roomError(error.message) : 'Удаление пока не подключено: администратору нужно запустить supabase/event-rooms-delete.sql.')
      return
    }
    const paths = (data || []) as string[]
    if (paths.length) await supabase.storage.from(ROOM_BUCKET).remove(paths)
    window.location.replace('/rooms')
  }
  const save = () => {
    const g = parseInt(guests, 10)
    void act('update_event_room', {
      p_room: room.id,
      p_title: title,
      p_event_date: date || null,
      p_city: city || null,
      p_venue: venue || null,
      p_guests: Number.isFinite(g) ? g : null,
    })
  }
  return (
    <details className={`${cardCls} p-5`}>
      <summary className={`${sectionTitle} cursor-pointer list-none`}><Icon name="gear" className="az-ii" /> Данные праздника и удаление комнаты</summary>
      <div className="grid md:grid-cols-2 gap-3 mt-4">
        <label className="block md:col-span-2">
          <span className={labelCls}>Название</span>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
        </label>
        <label className="block">
          <span className={labelCls}>Дата</span>
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="block">
          <span className={labelCls}>Гостей</span>
          <input type="number" min={0} max={5000} className={inputCls} value={guests} onChange={(e) => setGuests(e.target.value)} />
        </label>
        <label className="block">
          <span className={labelCls}>Город</span>
          <input className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} maxLength={120} />
        </label>
        <label className="block">
          <span className={labelCls}>Площадка</span>
          <input className={inputCls} value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={200} />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
        <button type="button" disabled={busy || !title.trim()} onClick={save} className={btnPrimary}>
          Сохранить
        </button>
        <button type="button" disabled={busy || deleting} onClick={remove} className="text-xs uppercase tracking-wider text-zinc-600 hover:text-red-400">
          {deleting ? 'Удаляем…' : 'Удалить комнату'}
        </button>
      </div>
      {delError && <p className="text-sm text-red-400 mt-2">{delError}</p>}
    </details>
  )
}

export default function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <RoomContent params={params} />
    </Suspense>
  )
}
