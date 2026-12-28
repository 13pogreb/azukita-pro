'use client'

// Кабинет → Участники клуба: каталог PRO с контактами коллег и «Предложить сотрудничество».
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import { formatMemberNo, isPro } from '@/lib/membership'
import { parseCategories } from '@/lib/categories'
import { Card, ClubOnly, ClubPage, Loading, MissingSql, useRequireUser } from '@/components/club/ui'
import Icon from '@/components/ui/Icon'

interface Member {
  id: string
  full_name: string | null
  category: string | null
  location: string | null
  avatar_url: string | null
  phone: string | null
  email: string | null
  pro_number: number | null
  pro_since: string | null
}

const waLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`

export default function ClubMembersPage() {
  const { loading, user } = useRequireUser()
  const isMember = user?.role === 'specialist' && isPro(user?.membership)
  const allowed = Boolean(user?.is_admin) || isMember
  const [members, setMembers] = useState<Member[] | null>(null)
  const [sqlMissing, setSqlMissing] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Все')
  const [target, setTarget] = useState<Member | null>(null)

  useEffect(() => {
    if (!allowed) return
    getSupabase()
      .rpc('pro_members')
      .then(({ data, error }: { data: Member[] | null; error: unknown }) => {
        if (error) setSqlMissing(true)
        setMembers(data || [])
      })
  }, [allowed])

  const categories = useMemo(() => {
    const set = new Set<string>()
    ;(members || []).forEach((m) => parseCategories(m.category).forEach((c) => set.add(c)))
    return ['Все', ...[...set].sort()]
  }, [members])

  const shown = (members || []).filter((m) => {
    const q = query.trim().toLowerCase()
    const matchQ = !q || [m.full_name, m.category, m.location].some((v) => v?.toLowerCase().includes(q))
    const matchC = category === 'Все' || parseCategories(m.category).includes(category)
    return matchQ && matchC
  })

  if (loading || !user) return <Loading />

  return (
    <ClubPage title="🤝 Участники клуба" subtitle="PRO-клуб · контакты коллег">
      {!allowed ? (
        <ClubOnly />
      ) : (
        <>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Собирайте команду под мероприятие: свадебному организатору нужен DJ, фотограф и декоратор, и все они здесь. Контакты видят
            только участники клуба. Клиентов, пришедших через AZUKITA, по правилам клуба оформляем через сайт.
          </p>
          {sqlMissing && <MissingSql />}
          <div className="flex flex-col md:flex-row gap-3">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по имени, категории или городу"
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-full px-5 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Категория"
              className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-3 text-sm text-zinc-300 focus:outline-none focus:border-amber-500/50"
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>

          {members === null ? (
            <Loading />
          ) : shown.length === 0 ? (
            <Card>
              <p className="text-sm text-zinc-400">Никого не нашли.</p>
            </Card>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {shown.map((m) => {
                const me = m.id === user.id
                return (
                  <Card key={m.id}>
                    <div className="flex items-start gap-4">
                      {m.avatar_url ? (
                        <img src={m.avatar_url} alt="" className="w-14 h-14 rounded-full object-cover border-2 border-amber-300 shrink-0" />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-zinc-800 border-2 border-amber-300/50 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <Link href={`/specialist/${m.id}`} className="text-zinc-100 font-medium hover:text-amber-200 truncate">
                            {m.full_name || 'Участник'} {me && <span className="text-xs text-zinc-500">(вы)</span>}
                          </Link>
                          <span className="font-mono text-xs text-amber-300 shrink-0">{formatMemberNo(m.pro_number)}</span>
                        </div>
                        <div className="text-[10px] uppercase tracking-widest text-amber-400/80 mt-0.5">{m.category || 'Специалист'}</div>
                        {m.location && <div className="text-xs text-zinc-500 mt-0.5"><Icon name="pin" className="az-ii" /> {m.location}</div>}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {m.phone && (
                        <>
                          <a href={`tel:${m.phone}`} className="px-3 py-2 rounded-full border border-zinc-800 hover:border-amber-500/50 text-zinc-200">
                            📞 {m.phone}
                          </a>
                          <a href={waLink(m.phone)} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-full border border-zinc-800 hover:border-emerald-500/50 text-emerald-300">
                            WhatsApp
                          </a>
                        </>
                      )}
                      {m.email && (
                        <a href={`mailto:${m.email}`} className="px-3 py-2 rounded-full border border-zinc-800 hover:border-amber-500/50 text-zinc-300 truncate max-w-full">
                          ✉️ {m.email}
                        </a>
                      )}
                    </div>
                    {isMember && !me && (
                      <button
                        type="button"
                        onClick={() => setTarget(m)}
                        className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
                      >
                        Предложить сотрудничество
                      </button>
                    )}
                  </Card>
                )
              })}
            </div>
          )}
        </>
      )}
      {target && <CollabModal target={target} onClose={() => setTarget(null)} />}
    </ClubPage>
  )
}

function CollabModal({ target, onClose }: { target: Member; onClose: () => void }) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setSending(true)
    setError('')
    const { error: err } = await getSupabase().rpc('pro_collab_send', { p_to: target.id, p_message: message })
    setSending(false)
    if (err) return setError(err.message)
    setSent(true)
    fetch('/api/telegram/notify-collab', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toId: target.id }),
      keepalive: true,
    }).catch(() => {})
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl border border-amber-500/40 bg-zinc-950 p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-amber-400">Предложить сотрудничество</div>
            <div className="text-lg text-zinc-100 mt-1">{target.full_name}</div>
          </div>
          <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-300 text-lg px-2" aria-label="Закрыть">
            <Icon name="x" className="az-ii" />
          </button>
        </div>
        {sent ? (
          <div className="space-y-4">
            <p className="text-sm text-emerald-300">Отправлено. Коллега увидит предложение в своём разделе PRO-клуба и получит уведомление в Telegram.</p>
            <button type="button" onClick={onClose} className="w-full py-3 bg-zinc-800 hover:bg-zinc-700 rounded-full text-xs uppercase tracking-wider">
              Готово
            </button>
          </div>
        ) : (
          <form onSubmit={send} className="space-y-3">
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              maxLength={1000}
              required
              placeholder="Например: 14 июня свадьба в Altea на 120 гостей, ищу DJ на вечер. Бюджет около 800 €. Интересно?"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50"
            />
            {error && <p className="text-sm text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={sending || message.trim().length < 5}
              className="w-full py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
            >
              {sending ? 'Отправляем...' : 'Отправить'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
