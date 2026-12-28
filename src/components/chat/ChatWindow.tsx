'use client'

// Окно переписки по заявке: аватарки собеседников, смайлики, даты между сообщениями.
// Новые сообщения прокручивают чат вниз, только если человек и так внизу:
// если он листает старую переписку, чат стоит на месте и показывает кнопку «↓ Новые сообщения».
import { toast } from '@/components/ui/Toaster'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import { statusLabel } from '@/lib/requestStatus'
import ChatOffers from './ChatOffers'
import type { Contacts } from '@/lib/geography'
import Icon from '@/components/ui/Icon'

export interface ChatMessage {
  id: string
  request_id: string
  sender_id: string
  receiver_id: string | null
  body: string
  created_at: string
}

export interface ChatRequest {
  id: string
  specialist_id: string
  client_id: string | null
  client_name: string
  client_phone?: string | null
  message?: string | null
  event_date: string
  status: string
}

export type ChatPerson = { name: string; avatar: string | null }

const EMOJIS = [
  '😊', '😂', '😍', '🥰', '😉', '😎', '🤔', '😅',
  '👍', '👌', '🙏', '🤝', '👏', '💪', '❤️', '🔥',
  '🎉', '🥂', '🍾', '💃', '🕺', '🎶', '🎤', '📸',
  '💍', '🎂', '✨', '🌸', '📅', '✅', '❌', '⏰',
]

// Аватарка: фото или первая буква имени в кружке
export function ChatAvatar({ person, size = 32 }: { person: ChatPerson; size?: number }) {
  const style = { width: size, height: size }
  if (person.avatar) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={person.avatar} alt="" style={style} className="shrink-0 rounded-full object-cover border border-amber-500/40" />
  }
  return (
    <span
      style={{ ...style, fontSize: Math.round(size * 0.42) }}
      className="shrink-0 rounded-full bg-gradient-to-br from-amber-400/30 to-amber-700/30 border border-amber-500/40 text-amber-100 font-medium flex items-center justify-center"
    >
      {(person.name || '?').trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

const dayKey = (iso: string) => new Date(iso).toDateString()

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  if (d.toDateString() === today.toDateString()) return 'Сегодня'
  if (d.toDateString() === yesterday.toDateString()) return 'Вчера'
  return d.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
  })
}

const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

function eventLabel(date: string) {
  const d = new Date(date)
  if (!date || Number.isNaN(d.getTime())) return date
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
}

export default function ChatWindow({
  request,
  userId,
  me,
  fallbackName,
  onClose,
}: {
  request: ChatRequest
  userId: string
  me: ChatPerson
  // Имя собеседника, пока не загрузился его профиль
  fallbackName: string
  onClose: () => void
}) {
  const supabase = getSupabase()
  const iAmSpecialist = request.specialist_id === userId
  const otherId = iAmSpecialist ? request.client_id : request.specialist_id
  const isGuestRequest = iAmSpecialist && !request.client_id

  const [other, setOther] = useState<ChatPerson>({ name: fallbackName, avatar: null })
  const [offerStatus, setOfferStatus] = useState<'sent' | 'accepted' | 'paid' | 'cancelled' | null>(null)
  const [contacts,setContacts]=useState<Contacts|null>(null)
  useEffect(()=>{ let active=true; setContacts(null); if(!otherId)return; const refresh=()=>{supabase.rpc('profile_contacts',{p_id:otherId}).then(({data,error}: {data: Contacts[] | null; error: unknown})=>{if(active)setContacts(error?null:(data?.[0] as Contacts)||null)})}; refresh(); const t=setInterval(()=>{if(document.visibilityState==='visible')refresh()},15000);return()=>{active=false;clearInterval(t)} },[otherId,offerStatus,request.id,supabase])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loaded, setLoaded] = useState(false)
  const [text, setText] = useState('')
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [showNewPill, setShowNewPill] = useState(false)

  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const atBottomRef = useRef(true)
  const lastIdRef = useRef<string | null>(null)
  const firstScrollRef = useRef(true)

  // Профиль собеседника: имя и фото
  useEffect(() => {
    if (!otherId) return
    let cancelled = false
    supabase
      .from('profiles')
      .select('id, full_name, avatar_url')
      .eq('id', otherId)
      .maybeSingle()
      .then(({ data }: { data: { full_name: string | null; avatar_url: string | null } | null }) => {
        if (cancelled || !data) return
        setOther({
          // Для клиента показываем имя из заявки: так его видит специалист
          name: (iAmSpecialist ? fallbackName : data.full_name) || data.full_name || fallbackName,
          avatar: data.avatar_url || null,
        })
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otherId])

  // Сообщения: подписка Realtime + запасной опрос раз в 4 секунды
  useEffect(() => {
    const requestId = request.id
    let cancelled = false

    // Объединяет сообщения с сервера с уже показанными: без дублей,
    // временные (ещё не подтверждённые) заменяются настоящими.
    // Если ничего нового нет, возвращает прежний список, чтобы чат не перерисовывался и не прыгал.
    const mergeMessages = (incoming: ChatMessage[]) => {
      setMessages((prev) => {
        const byId = new Map<string, ChatMessage>()
        prev.forEach((m) => byId.set(m.id, m))
        let changed = false
        incoming.forEach((m) => {
          if (m.request_id !== requestId || byId.has(m.id)) return
          changed = true
          byId.set(m.id, m)
          const temp = [...byId.values()].find(
            (t) => t.id.startsWith('temp-') && t.sender_id === m.sender_id && t.body === m.body
          )
          if (temp) byId.delete(temp.id)
        })
        if (!changed) return prev
        return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
      })
    }

    let fetching = false
    let subscribed = false
    let lastFetch = 0
    const fetchMessages = async () => {
      if (fetching || cancelled) return
      fetching = true
      lastFetch = Date.now()
      try {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('request_id', requestId)
        .order('created_at', { ascending: true })
      if (cancelled) return
      if (data) mergeMessages(data as ChatMessage[])
      setLoaded(true)
      } finally { fetching = false }
    }

    fetchMessages()

    const channel = supabase
      .channel(`chat_${requestId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `request_id=eq.${requestId}` },
        (payload: { new: unknown }) => mergeMessages([payload.new as ChatMessage])
      )
      .subscribe((status: string) => { subscribed = status === 'SUBSCRIBED'; if (subscribed) fetchMessages() })

    const poll = setInterval(() => {
      if (document.visibilityState === 'visible' && (!subscribed || Date.now() - lastFetch >= 24000)) fetchMessages()
    }, 4000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchMessages()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.id])

  // Закрытие по Esc
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (emojiOpen) setEmojiOpen(false)
        else onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [emojiOpen, onClose])

  // Страница под чатом не прокручивается, пока чат открыт
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const scrollToBottom = (smooth: boolean) => {
    const el = listRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
    atBottomRef.current = true
    setShowNewPill(false)
  }

  const onScroll = () => {
    const el = listRef.current
    if (!el) return
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (atBottomRef.current) setShowNewPill(false)
  }

  // Прокрутка только когда пришло новое сообщение (а не при каждом опросе сервера)
  useLayoutEffect(() => {
    const last = messages[messages.length - 1]
    if (!last || last.id === lastIdRef.current) return
    lastIdRef.current = last.id
    if (firstScrollRef.current) {
      firstScrollRef.current = false
      scrollToBottom(false)
    } else if (atBottomRef.current || last.sender_id === userId) {
      scrollToBottom(true)
    } else {
      setShowNewPill(true)
    }
  }, [messages, userId])

  const send = async () => {
    const body = text.trim()
    const receiverId = iAmSpecialist ? request.client_id : request.specialist_id
    if (!body || !receiverId) return
    setText('')
    setEmojiOpen(false)

    const temp: ChatMessage = {
      id: 'temp-' + Date.now(),
      request_id: request.id,
      sender_id: userId,
      receiver_id: receiverId,
      body,
      created_at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, temp])

    const { data: saved, error } = await supabase
      .from('messages')
      .insert([{ request_id: request.id, sender_id: userId, receiver_id: receiverId, body }])
      .select()
      .single()

    if (error) {
      toast('Ошибка отправки сообщения: ' + error.message, true)
      setMessages((prev) => prev.filter((m) => m.id !== temp.id))
      setText(body)
      return
    }
    if (saved) {
      const real = saved as ChatMessage
      // Уведомляем получателя в Telegram (только факт сообщения, без текста)
      fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: real.id }),
        keepalive: true,
      }).catch(() => {})
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== temp.id)
        return withoutTemp.some((m) => m.id === real.id) ? withoutTemp : [...withoutTemp, real]
      })
    }
  }

  const insertEmoji = (emoji: string) => {
    const el = inputRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const next = text.slice(0, start) + emoji + text.slice(end)
    setText(next)
    requestAnimationFrame(() => {
      if (!el) return
      el.focus()
      const pos = start + emoji.length
      el.setSelectionRange(pos, pos)
    })
  }

  // Поле ввода растёт вместе с текстом (до 5 строк)
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 132) + 'px'
  }, [text])

  const otherRole = iAmSpecialist ? 'Клиент' : 'Специалист'

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-stretch md:items-center justify-center md:p-6">
      <div
        role="dialog"
        aria-label={`Чат: ${other.name}`}
        className="relative w-full md:max-w-2xl h-[100dvh] md:h-[86vh] md:max-h-[860px] flex flex-col bg-zinc-950 md:border md:border-zinc-800 md:rounded-3xl overflow-hidden shadow-2xl shadow-black/60"
      >
        {/* Шапка: с кем переписка */}
        <div className="flex items-center gap-3 px-3 md:px-5 py-3 border-b border-zinc-800 bg-zinc-900/80 backdrop-blur">
          <button
            type="button"
            onClick={onClose}
            aria-label="Назад"
            className="md:hidden shrink-0 w-10 h-10 flex items-center justify-center rounded-full text-zinc-300 hover:bg-zinc-800 text-xl"
          >
            ←
          </button>
          <ChatAvatar person={other} size={44} />
          <div className="min-w-0 flex-1">
            <div className="text-base font-medium text-amber-50 truncate">{other.name}</div>
            <div className="text-xs text-zinc-500 truncate">
              {otherRole} · событие {eventLabel(request.event_date)}
            </div>
          </div>
          <span className="hidden sm:inline shrink-0 text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
            {!['cancelled', 'rejected', 'completed'].includes(request.status) && offerStatus === 'accepted' ? 'Ожидает оплаты' : !['cancelled', 'rejected', 'completed'].includes(request.status) && offerStatus === 'paid' ? 'Сбор оплачен' : statusLabel(request.status)}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть чат"
            className="hidden md:flex shrink-0 w-10 h-10 items-center justify-center rounded-full text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 text-lg"
          >
            <Icon name="x" className="az-ii" />
          </button>
        </div>

        {/* Переписка */}
        <div
          ref={listRef}
          onScroll={onScroll}
          className="flex-1 overflow-y-auto px-3 md:px-6 py-4 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.07),transparent_60%)]"
        >
          {!loaded ? (
            <div className="h-full flex items-center justify-center text-xs text-zinc-600 uppercase tracking-widest">Загрузка…</div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6">
              <ChatAvatar person={other} size={64} />
              <div className="text-sm text-zinc-300">Начните переписку с {other.name}</div>
              <div className="text-xs text-zinc-500 max-w-xs">
                Обсудите детали праздника здесь, на сайте. Собеседник получит уведомление.
              </div>
              <div className="flex gap-2 pt-1 flex-wrap justify-center">
                {['Здравствуйте! 👋', 'Дата ещё свободна?', 'Спасибо! 🙏'].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setText(q)
                      inputRef.current?.focus()
                    }}
                    className="px-3 py-1.5 rounded-full border border-zinc-800 bg-zinc-900 text-xs text-zinc-300 hover:border-amber-500/50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, i) => {
              const prev = messages[i - 1]
              const next = messages[i + 1]
              const isMe = msg.sender_id === userId
              const newDay = !prev || dayKey(prev.created_at) !== dayKey(msg.created_at)
              const sameAsNext =
                next &&
                next.sender_id === msg.sender_id &&
                dayKey(next.created_at) === dayKey(msg.created_at) &&
                new Date(next.created_at).getTime() - new Date(msg.created_at).getTime() < 5 * 60_000
              const sameAsPrev =
                !newDay &&
                prev &&
                prev.sender_id === msg.sender_id &&
                new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000
              const pending = msg.id.startsWith('temp-')
              return (
                <div key={msg.id}>
                  {newDay && (
                    <div className="flex justify-center my-4">
                      <span className="px-3 py-1 rounded-full bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-400">
                        {dayLabel(msg.created_at)}
                      </span>
                    </div>
                  )}
                  <div className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'} ${sameAsPrev ? 'mt-1' : 'mt-3'}`}>
                    {!isMe && (sameAsNext ? <span className="w-8 shrink-0" /> : <ChatAvatar person={other} size={32} />)}
                    <div
                      className={`max-w-[78%] md:max-w-[70%] px-3.5 py-2 text-[15px] leading-snug whitespace-pre-wrap break-words shadow-sm ${
                        isMe
                          ? `bg-gradient-to-br from-amber-400 to-amber-500 text-zinc-950 rounded-2xl ${sameAsNext ? '' : 'rounded-br-md'}`
                          : `bg-zinc-800/90 border border-zinc-700/60 text-zinc-100 rounded-2xl ${sameAsNext ? '' : 'rounded-bl-md'}`
                      }`}
                    >
                      {msg.body}
                      <span
                        className={`float-right ml-2 mt-1.5 text-[10px] leading-none select-none ${
                          isMe ? 'text-zinc-900/60' : 'text-zinc-500'
                        }`}
                      >
                        {timeLabel(msg.created_at)}
                        {isMe && <span className="ml-1">{pending ? '🕓' : '✓'}</span>}
                      </span>
                    </div>
                    {isMe && (sameAsNext ? <span className="w-8 shrink-0" /> : <ChatAvatar person={me} size={32} />)}
                  </div>
                </div>
              )
            })
          )}
          {isGuestRequest ? (
            <div className="mt-4 p-4 border border-amber-500/30 bg-amber-500/5 rounded-2xl text-sm space-y-2">
              <div className="font-medium text-amber-200">Заявка от гостя без аккаунта на сайте</div>
              <p className="text-xs text-zinc-400">
                Свяжитесь с клиентом напрямую по оставленному контакту:
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {request.client_phone && (
                  <span className="font-mono text-sm text-emerald-400">{request.client_phone}</span>
                )}
              </div>
              {request.message && (
                <p className="text-xs text-zinc-300 pt-1">«{request.message}»</p>
              )}
            </div>
          ) : contacts ? (
            <div className="p-3 border border-emerald-500/30 rounded-xl text-sm"><strong>Контакты собеседника</strong>{Object.entries(contacts).filter(([,v])=>v).map(([k,v])=><p key={k} className="break-all">{k==='phone'?'Телефон':k}: {v}</p>)}</div>
          ) : (
            <p className="text-xs text-zinc-400">Контакты открываются после оплаты брони.</p>
          )}
          <ChatOffers key={request.id} request={request} userId={userId} onOfferStatus={setOfferStatus} />
        </div>

        {/* Кнопка «новые сообщения», если человек листает старую переписку */}
        {showNewPill && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="absolute left-1/2 -translate-x-1/2 bottom-24 px-4 py-2 rounded-full bg-amber-500 text-zinc-950 text-xs font-bold shadow-lg"
          >
            ↓ Новые сообщения
          </button>
        )}

        {/* Смайлики */}
        {emojiOpen && (
          <div className="border-t border-zinc-800 bg-zinc-900 px-3 py-3">
            <div className="grid grid-cols-8 gap-1">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => insertEmoji(e)}
                  className="h-10 rounded-xl text-2xl hover:bg-zinc-800 active:scale-90 transition"
                  aria-label={`Смайлик ${e}`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Поле ввода */}
        {isGuestRequest ? (
          <div className="px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-zinc-800 bg-zinc-900/80 text-center text-xs text-zinc-400">
            Чат недоступен для гостевой заявки — используйте телефон или WhatsApp клиента выше.
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
            className="flex items-end gap-2 px-3 md:px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-zinc-800 bg-zinc-900/80"
          >
            <button
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              aria-label="Смайлики"
              aria-pressed={emojiOpen}
              className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center text-xl transition ${
                emojiOpen ? 'bg-amber-500/20' : 'hover:bg-zinc-800'
              }`}
            >
              😊
            </button>
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  send()
                }
              }}
              enterKeyHint="send"
              placeholder="Сообщение…"
              className="flex-1 min-w-0 resize-none bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-2.5 text-[15px] leading-snug text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/70"
            />
            <button
              type="submit"
              aria-label="Отправить"
              disabled={!text.trim()}
              className="shrink-0 w-11 h-11 rounded-full bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-600 text-zinc-950 flex items-center justify-center text-lg transition shadow-md"
            >
              ➤
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
