'use client'

// «Продвижение»: специалисты (и рестораны) находят блогеров, таргетологов, SMM и агентства
// и заказывают пакет. Заказ — обычная заявка: дальше чат, «Выполнена», отзыв.
// Клиенты и гости этот раздел не видят.
import { toast } from '@/components/ui/Toaster'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import { canSeePromotion } from '@/components/nav/links'
import {
  MARKETER_KINDS,
  MARKETER_TOPICS,
  formatEuro,
  formatFollowers,
  isBloggerKind,
  kindInfo,
  socialHref,
  socialNick,
  type MarketerKind,
  type MarketerPackage,
  type MarketerProfile,
} from '@/lib/marketers'
import Icon from '@/components/ui/Icon'

const FOLLOWER_STEPS = [
  { value: 0, label: 'Любое' },
  { value: 1000, label: 'от 1 тыс.' },
  { value: 5000, label: 'от 5 тыс.' },
  { value: 10000, label: 'от 10 тыс.' },
  { value: 50000, label: 'от 50 тыс.' },
  { value: 100000, label: 'от 100 тыс.' },
]

const select =
  'bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-200 focus:border-amber-500 outline-none'
const input =
  'w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:border-amber-500 outline-none'

type Order = { marketer: MarketerProfile; pkg: MarketerPackage }

export default function PromotionPage() {
  const supabase = getSupabase()
  const { loading: userLoading, user } = useCurrentUser()
  const allowed = canSeePromotion(user) || Boolean(user?.is_admin)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [marketers, setMarketers] = useState<MarketerProfile[]>([])
  const [packages, setPackages] = useState<MarketerPackage[]>([])

  const [kind, setKind] = useState<MarketerKind | 'all'>('all')
  const [city, setCity] = useState('')
  const [topic, setTopic] = useState('')
  const [minFollowers, setMinFollowers] = useState(0)

  const [order, setOrder] = useState<Order | null>(null)
  const [orderForm, setOrderForm] = useState({ name: '', phone: '', date: '', message: '' })
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (userLoading) return
    if (!user) {
      window.location.href = '/auth?next=/dashboard/promotion'
      return
    }
    if (!allowed) return
    const load = async () => {
      const [mRes, pRes] = await Promise.all([
        supabase.from('marketer_profiles').select('*').eq('moderation_status', 'approved').order('followers', { ascending: false, nullsFirst: false }),
        supabase.from('marketer_packages').select('*').eq('is_active', true).order('price'),
      ])
      if (mRes.error) setError('Раздел ещё не включён в базе. Администратору нужно выполнить скрипт supabase/marketers.sql.')
      setMarketers((mRes.data || []) as MarketerProfile[])
      setPackages((pRes.data || []) as MarketerPackage[])
      setLoading(false)
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, user?.id, allowed])

  const cities = useMemo(
    () => [...new Set(marketers.map((m) => (m.city || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru')),
    [marketers]
  )

  const list = marketers.filter((m) => {
    if (kind !== 'all' && m.kind !== kind) return false
    if (city && (m.city || '').trim() !== city) return false
    if (topic && !(m.topics || []).includes(topic)) return false
    if (minFollowers > 0 && (m.followers || 0) < minFollowers) return false
    return true
  })

  const openOrder = (marketer: MarketerProfile, pkg: MarketerPackage) => {
    setOrder({ marketer, pkg })
    setSent(false)
    setOrderForm((f) => ({ ...f, name: f.name || user?.full_name || '' }))
  }

  const sendOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!order || !user) return
    if (!orderForm.name.trim() || !orderForm.phone.trim() || !orderForm.date) {
      toast('Заполните имя, телефон и желаемую дату', true)
      return
    }
    setSending(true)
    const { marketer, pkg } = order
    const { error: insertError } = await supabase.from('requests').insert([
      {
        specialist_id: marketer.id,
        client_id: user.id,
        service_id: null,
        client_name: orderForm.name.trim(),
        client_phone: orderForm.phone.trim(),
        city: marketer.city || null,
        budget: formatEuro(pkg.price),
        event_date: orderForm.date,
        message: `[Пакет: ${pkg.title} (${formatEuro(pkg.price)})] ${orderForm.message.trim()}`.trim(),
        status: 'new',
      },
    ])
    setSending(false)
    if (insertError) {
      toast('Не получилось отправить заявку: ' + insertError.message, true)
      return
    }
    fetch('/api/telegram/notify-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ specialistId: marketer.id }),
      keepalive: true,
    }).catch(() => {})
    setSent(true)
    setOrderForm((f) => ({ ...f, date: '', message: '' }))
  }

  if (!userLoading && user && !allowed) {
    return (
      <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 px-4 py-6 md:p-12">
        <div className="max-w-xl mx-auto text-center text-sm text-zinc-400 py-20">
          Раздел «Продвижение» доступен специалистам и ресторанам.
        </div>
      </main>
    )
  }

  if (userLoading || loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка…
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 px-4 py-6 md:p-12">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-zinc-800 pb-6">
          <h1 className="text-2xl font-light tracking-wide text-amber-100">Продвижение</h1>
          <p className="text-sm text-zinc-400 mt-2 max-w-2xl">
            Блогеры, таргетологи, SMM и агентства, которые помогут получить больше клиентов. Все анкеты проверены
            администратором. Выберите пакет и отправьте заявку, договориться можно в чате в кабинете.
          </p>
        </div>

        {error && <div className="border border-amber-500/30 bg-amber-500/10 text-amber-200 rounded-2xl p-4 text-sm">{error}</div>}

        {/* Фильтры */}
        <section className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
            {[{ id: 'all' as const, label: 'Все', icon: '✨' }, ...MARKETER_KINDS.filter((k) => k.id !== 'other')].map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setKind(k.id)}
                className={`shrink-0 px-4 py-2 rounded-full text-sm border transition ${
                  kind === k.id ? 'bg-amber-500 text-zinc-950 border-amber-500 font-medium' : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                {k.icon} {k.id === 'all' ? k.label : k.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select className={select} value={city} onChange={(e) => setCity(e.target.value)} aria-label="Город">
              <option value="">Все города</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select className={select} value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Тематика">
              <option value="">Любая тематика</option>
              {MARKETER_TOPICS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              className={select}
              value={minFollowers}
              onChange={(e) => setMinFollowers(Number(e.target.value))}
              aria-label="Подписчики"
              disabled={kind !== 'all' && kind !== 'blogger'}
            >
              {FOLLOWER_STEPS.map((s) => (
                <option key={s.value} value={s.value}>
                  Подписчики: {s.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Список */}
        {list.length === 0 ? (
          <div className="text-center py-16 text-zinc-500 text-sm border border-dashed border-zinc-800 rounded-3xl">
            {marketers.length === 0 ? 'Скоро здесь появятся первые проверенные блогеры и агентства.' : 'Никого не нашли. Попробуйте убрать фильтры.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {list.map((m) => (
              <MarketerCard key={m.id} m={m} packages={packages.filter((p) => p.marketer_id === m.id)} onOrder={(pkg) => openOrder(m, pkg)} />
            ))}
          </div>
        )}

        <p className="text-xs text-zinc-600">
          Вы тоже занимаетесь продвижением? Зарегистрируйте отдельный аккаунт с типом «Реклама и продвижение».
        </p>
      </div>

      {/* Окно заказа */}
      {order && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center z-50 p-0 md:p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-t-3xl md:rounded-3xl w-full max-w-md p-6 space-y-4 max-h-[100dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-500">Заявка</div>
                <h3 className="text-lg text-amber-100 mt-1">{order.marketer.display_name}</h3>
                <div className="text-sm text-zinc-300 mt-1">
                  {order.pkg.title} · <span className="font-mono text-emerald-400">{formatEuro(order.pkg.price)}</span>
                </div>
              </div>
              <button type="button" onClick={() => setOrder(null)} className="text-zinc-500 hover:text-zinc-200 text-2xl leading-none px-2" aria-label="Закрыть">
                ×
              </button>
            </div>

            {sent ? (
              <div className="space-y-4">
                <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 rounded-2xl p-4 text-sm">
                  Заявка отправлена! Ответ придёт в чат в вашем кабинете.
                </div>
                <div className="flex gap-2">
                  <Link href="/dashboard" className="px-5 py-2.5 bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-xl">
                    Открыть заявки
                  </Link>
                  <button type="button" onClick={() => setOrder(null)} className="px-5 py-2.5 text-xs text-zinc-400">
                    Закрыть
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={sendOrder} className="space-y-3">
                <input className={input} value={orderForm.name} onChange={(e) => setOrderForm({ ...orderForm, name: e.target.value })} placeholder="Ваше имя" />
                <input className={input} type="tel" value={orderForm.phone} onChange={(e) => setOrderForm({ ...orderForm, phone: e.target.value })} placeholder="Телефон" />
                <label className="block text-xs text-zinc-500 space-y-1">
                  <span>Желаемая дата публикации или старта</span>
                  <input className={input} type="date" value={orderForm.date} onChange={(e) => setOrderForm({ ...orderForm, date: e.target.value })} />
                </label>
                <textarea
                  className={input}
                  rows={3}
                  value={orderForm.message}
                  onChange={(e) => setOrderForm({ ...orderForm, message: e.target.value })}
                  placeholder="Что нужно прорекламировать, пожелания"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-xl transition disabled:opacity-60"
                >
                  {sending ? 'Отправка…' : 'Отправить заявку'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  )
}

function MarketerCard({ m, packages, onOrder }: { m: MarketerProfile; packages: MarketerPackage[]; onOrder: (p: MarketerPackage) => void }) {
  const info = kindInfo(m.kind)
  const ig = socialHref(m.instagram_url, 'instagram')
  const tt = socialHref(m.tiktok_url, 'tiktok')
  const web = socialHref(m.website_url, 'web')
  return (
    <article className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 flex flex-col gap-4">
      <div className="flex items-start gap-4">
        <div className="w-16 h-16 rounded-full overflow-hidden bg-zinc-800 border border-zinc-700 shrink-0 flex items-center justify-center text-2xl">
          {m.avatar_url ? <img src={m.avatar_url} alt="" className="w-full h-full object-cover" /> : info.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-amber-100 font-medium text-lg truncate">{m.display_name}</div>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-fuchsia-500/10 text-fuchsia-300 border border-fuchsia-500/20">
              {info.icon} {info.label}
            </span>
            {m.city && <span className="text-zinc-400"><Icon name="pin" className="az-ii" /> {m.city}</span>}
            {isBloggerKind(m.kind) && m.followers ? (
              <span className="text-zinc-300">
                <Icon name="friends" className="az-ii" /> <b className="font-medium">{formatFollowers(m.followers)}</b> подписчиков
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {(m.topics || []).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {(m.topics || []).map((t) => (
            <span key={t} className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
              {t}
            </span>
          ))}
        </div>
      )}

      {m.bio && <p className="text-sm text-zinc-400 line-clamp-3">{m.bio}</p>}

      {(ig || tt || web) && (
        <div className="flex flex-wrap gap-3 text-xs">
          {ig && (
            <a href={ig} target="_blank" rel="noopener noreferrer nofollow" className="text-amber-300 hover:text-amber-200">
              Instagram {socialNick(m.instagram_url)}
            </a>
          )}
          {tt && (
            <a href={tt} target="_blank" rel="noopener noreferrer nofollow" className="text-amber-300 hover:text-amber-200">
              TikTok {socialNick(m.tiktok_url)}
            </a>
          )}
          {web && (
            <a href={web} target="_blank" rel="noopener noreferrer nofollow" className="text-amber-300 hover:text-amber-200">
              Сайт / портфолио
            </a>
          )}
        </div>
      )}

      {(m.portfolio_images || []).length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {(m.portfolio_images || []).slice(0, 6).map((u) => (
            <a key={u} href={u} target="_blank" rel="noreferrer" className="shrink-0">
              <img src={u} alt="Кейс" className="w-16 h-16 rounded-xl object-cover border border-zinc-800" />
            </a>
          ))}
        </div>
      )}

      <div className="border-t border-zinc-800 pt-4 space-y-2 mt-auto">
        {packages.length === 0 ? (
          <div className="text-xs text-zinc-500">Пакеты пока не добавлены</div>
        ) : (
          packages.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3">
              <div className="min-w-0">
                <div className="text-sm text-zinc-100">{p.title}</div>
                {p.description && <div className="text-[11px] text-zinc-500 line-clamp-2">{p.description}</div>}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-emerald-400 text-sm">{formatEuro(p.price)}</span>
                <button
                  type="button"
                  onClick={() => onOrder(p)}
                  className="px-3 py-2 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-zinc-950 border border-amber-500/30 font-bold text-[11px] uppercase tracking-wider rounded-xl transition"
                >
                  Заказать
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </article>
  )
}
