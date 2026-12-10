'use client'

// Комната праздника → «Команда праздника» и «Общий чат». SQL: supabase/event-rooms-team.sql
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { btnAmber, btnGhost, btnPrimary, cardCls, inputCls, sectionTitle } from '@/components/planner/ui'
import { getSupabase } from '@/lib/useCurrentUser'
import { formatPublicCategories } from '@/lib/categories'
import { roomError, roomTeamLink, type EventRoom, type RoomMessage, type RoomPerson } from '@/lib/eventRooms'

type Found = { id: string; full_name: string | null; category: string | null; avatar_url: string | null }

export function PersonAvatar({ person, size = 9 }: { person: { full_name: string | null; avatar_url: string | null }; size?: 7 | 9 }) {
  const cls = size === 7 ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm'
  if (person.avatar_url)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={person.avatar_url} alt="" className={`${cls} rounded-full object-cover shrink-0`} loading="lazy" />
  return (
    <div className={`${cls} rounded-full bg-zinc-800 flex items-center justify-center text-amber-200 shrink-0`}>
      {(person.full_name || '?').slice(0, 1).toUpperCase()}
    </div>
  )
}

export function RoomTeam({
  room,
  people,
  userId,
  role,
  onChanged,
}: {
  room: EventRoom
  people: RoomPerson[]
  userId: string
  role: string | null
  onChanged: () => void
}) {
  const isOwner = role === 'owner'
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<Found[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')
  const teamReady = room.team_token !== undefined

  useEffect(() => {
    void Promise.resolve().then(() => setOrigin(window.location.origin))
  }, [])

  // Поиск специалистов сайта по имени или категории
  useEffect(() => {
    const q = query.trim()
    if (!adding || q.length < 2) return
    const t = setTimeout(async () => {
      const safe = q.replace(/[%,()]/g, ' ')
      const { data } = await getSupabase()
        .from('profiles')
        .select('id, full_name, category, avatar_url')
        .eq('role', 'specialist')
        .eq('is_active', true)
        .eq('moderation_status', 'approved')
        .or(`full_name.ilike.%${safe}%,category.ilike.%${safe}%`)
        .limit(8)
      setFound(((data || []) as Found[]).filter((f) => !people.some((p) => p.user_id === f.id)))
    }, 300)
    return () => clearTimeout(t)
  }, [query, adding, people])

  const run = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    const { error: e } = await getSupabase().rpc(fn, args)
    setBusy(false)
    if (e) {
      setError(roomError(e.message))
      return false
    }
    onChanged()
    return true
  }

  const link = origin && room.team_token ? roomTeamLink(room.team_token, origin) : ''
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* ссылку видно в поле */
    }
  }

  return (
    <section className={`${cardCls} p-5`}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className={sectionTitle}>Команда праздника</div>
        {isOwner && teamReady && !adding && (
          <button type="button" className={btnAmber} onClick={() => setAdding(true)}>
            + Позвать
          </button>
        )}
      </div>
      <ul className="space-y-2.5">
        {people.map((p) => (
          <li key={p.user_id} className="flex items-center gap-3">
            <PersonAvatar person={p} />
            <div className="min-w-0 flex-1">
              <div className="text-sm text-zinc-200 truncate">
                {p.full_name || 'Без имени'}
                {p.user_id === userId && <span className="text-zinc-500"> (вы)</span>}
              </div>
              <div className="text-xs text-zinc-500 truncate">
                {p.role === 'client' ? 'Клиент' : p.role === 'owner' ? `${p.title ? p.title + ' · ' : ''}собрал(а) команду` : p.title || 'Специалист'}
              </div>
            </div>
            {p.role !== 'client' && p.user_id !== userId && (
              <Link href={`/specialist/${p.user_id}`} className="text-xs text-zinc-500 hover:text-amber-200">
                анкета
              </Link>
            )}
            {p.role === 'specialist' && (isOwner || p.user_id === userId) && (
              <button
                type="button"
                disabled={busy}
                className="text-xs text-zinc-600 hover:text-red-400"
                onClick={() => {
                  const self = p.user_id === userId
                  if (!window.confirm(self ? 'Выйти из комнаты праздника?' : `Убрать ${p.full_name || 'специалиста'} из команды?`)) return
                  void run('event_room_remove_specialist', { p_room: room.id, p_user: p.user_id }).then((ok) => {
                    if (ok && self) window.location.replace('/rooms')
                  })
                }}
              >
                {p.user_id === userId ? 'выйти' : 'убрать'}
              </button>
            )}
          </li>
        ))}
        {!room.client_id && <li className="text-xs text-amber-300">Клиент {room.client_name || ''} ещё не вошёл по ссылке</li>}
      </ul>

      {adding && (
        <div className="mt-4 pt-4 border-t border-zinc-800 space-y-3">
          <input
            className={inputCls}
            autoFocus
            placeholder="Имя или категория: «декоратор», «Андрей»…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.trim().length >= 2 && (
            <ul className="space-y-1.5">
              {found.map((f) => {
                const cat = formatPublicCategories(f.category)
                return (
                  <li key={f.id} className="flex items-center gap-3">
                    <PersonAvatar person={f} size={7} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-zinc-200 truncate">{f.full_name}</div>
                      <div className="text-xs text-zinc-500 truncate">{cat}</div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      className={btnGhost}
                      onClick={async () => {
                        if (await run('event_room_add_specialist', { p_room: room.id, p_user: f.id, p_title: cat.split(',')[0] || null })) {
                          setQuery('')
                          setFound([])
                        }
                      }}
                    >
                      Добавить
                    </button>
                  </li>
                )
              })}
              {found.length === 0 && <li className="text-xs text-zinc-500">Никого не нашли. Позовите по ссылке ниже.</li>}
            </ul>
          )}
          <div className="rounded-2xl border border-zinc-800 p-3 space-y-2">
            <div className="text-xs text-zinc-400">
              Коллеги ещё нет на AZUKITA? Отправьте ссылку: он зарегистрируется как специалист и сразу попадёт в команду.
            </div>
            <div className="flex gap-2">
              <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={`${inputCls} font-mono !text-xs`} />
              <button type="button" onClick={copy} className={btnGhost}>
                {copied ? '✓' : 'Копировать'}
              </button>
            </div>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Зову тебя в команду праздника «${room.title}» на AZUKITA: ${link}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs text-emerald-300 hover:text-emerald-200"
            >
              Отправить в WhatsApp
            </a>
          </div>
          <button type="button" className="text-xs text-zinc-500 hover:text-amber-200" onClick={() => setAdding(false)}>
            Готово
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-400 mt-3">{error}</p>}
      {!teamReady && isOwner && (
        <p className="text-xs text-zinc-600 mt-4">Команда праздника заработает после запуска supabase/event-rooms-team.sql.</p>
      )}
    </section>
  )
}

const urlRe = /(https:\/\/[^\s]+)/g

// Ссылки в сообщениях делаем кликабельными, остальное — обычный текст
function Linkify({ text }: { text: string }) {
  return (
    <>
      {text.split(urlRe).map((part, i) =>
        part.startsWith('https://') ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="underline text-amber-200 break-all">
            {part}
          </a>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  )
}

export function RoomChat({ room, people, userId, role }: { room: EventRoom; people: RoomPerson[]; userId: string; role: string | null }) {
  const [messages, setMessages] = useState<RoomMessage[]>([])
  const [missing, setMissing] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const supabase = getSupabase()
    let cancelled = false
    const merge = (list: RoomMessage[]) =>
      setMessages((old) => {
        const map = new Map(old.map((m) => [m.id, m]))
        for (const m of list) map.set(m.id, m)
        return [...map.values()].sort((a, b) => a.id - b.id).slice(-200)
      })
    const fetchLatest = async () => {
      const { data, error } = await supabase
        .from('event_room_messages')
        .select('id, room_id, sender_id, body, created_at')
        .eq('room_id', room.id)
        .order('id', { ascending: false })
        .limit(100)
      if (cancelled) return
      if (error) return setMissing(true)
      merge((data || []) as RoomMessage[])
    }
    void fetchLatest()
    const channel = supabase
      .channel(`room_chat_${room.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'event_room_messages', filter: `room_id=eq.${room.id}` },
        (payload: { new: unknown }) => merge([payload.new as RoomMessage])
      )
      .subscribe()
    // Запасной вариант, если живое обновление не подключилось: раз в 20 секунд, пока вкладка открыта
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') void fetchLatest()
    }, 20000)
    return () => {
      cancelled = true
      clearInterval(poll)
      supabase.removeChannel(channel)
    }
  }, [room.id])

  // Прокручиваем только ленту сообщений, не всю страницу
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length])

  if (missing) return null

  const send = async () => {
    const body = text.trim()
    if (!body) return
    setSending(true)
    setError('')
    const { data, error: e } = await getSupabase()
      .from('event_room_messages')
      .insert({ room_id: room.id, body })
      .select('id, room_id, sender_id, body, created_at')
      .single()
    setSending(false)
    if (e || !data) return setError('Не получилось отправить. Попробуйте ещё раз.')
    setText('')
    setMessages((old) => (old.some((m) => m.id === data.id) ? old : [...old, data as RoomMessage]))
    fetch('/api/telegram/notify-room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: data.id }),
      keepalive: true,
    }).catch(() => {})
  }

  const nameOf = (id: string) => {
    const p = people.find((x) => x.user_id === id)
    if (!p) return 'Участник'
    const who = p.role === 'client' ? 'клиент' : p.title || 'специалист'
    return `${p.full_name || 'Без имени'}, ${who}`
  }

  return (
    <section className={`${cardCls} p-5 flex flex-col`}>
      <div className="flex items-center justify-between mb-3">
        <div className="text-[11px] uppercase tracking-[0.2em] text-amber-400">Общий чат</div>
        <div className="text-xs text-zinc-500">{people.length} участников</div>
      </div>
      <div ref={listRef} className="max-h-[420px] min-h-[120px] overflow-y-auto space-y-2 pr-1">
        {messages.length === 0 && (
          <p className="text-sm text-zinc-500">Один чат на клиента и всю команду. Напишите первое сообщение.</p>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === userId
          const author = people.find((x) => x.user_id === m.sender_id)
          return (
            <div key={m.id} className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
              <PersonAvatar person={author || { full_name: '?', avatar_url: null }} size={7} />
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-amber-900/40' : 'bg-zinc-800/70'}`}>
                <div className={`text-[11px] mb-0.5 ${mine ? 'text-amber-200/80' : 'text-zinc-400'}`}>
                  {mine ? `Вы · ${nameOf(m.sender_id)}` : nameOf(m.sender_id)}
                </div>
                <div className="text-zinc-100 whitespace-pre-wrap break-words">
                  <Linkify text={m.body} />
                </div>
                <div className="text-[10px] text-zinc-500 mt-0.5 text-right">
                  {new Date(m.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>
          )
        })}
      </div>
      {role && (
        <div className="mt-3 flex gap-2">
          <textarea
            className={`${inputCls} resize-none`}
            rows={1}
            maxLength={2000}
            placeholder="Написать всем… (текст и ссылки)"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <button type="button" disabled={sending || !text.trim()} onClick={send} className={btnPrimary}>
            ➤
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-400 mt-2">{error}</p>}
    </section>
  )
}
