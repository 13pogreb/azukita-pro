'use client'

import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { Suspense, use, useCallback, useEffect, useMemo, useState } from 'react'
import Footer from '@/components/Footer'
import { SPECIALIST_CATEGORIES, parseCategories } from '@/lib/categories'
import {
  TENDER_COMMISSION_PERCENT,
  TENDER_STATUS_LABELS,
  TENDER_STATUS_STYLES,
  effectiveStatus,
  formatEuro,
  formatEventDate,
  notifyTender,
  tenderError,
  timeLeft,
  type Tender,
  type TenderBid,
  type TenderOffer,
  earlyHoursLeft,
} from '@/lib/tenders'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { isTop } from '@/lib/membership'
import Icon from '@/components/ui/Icon'

interface Me {
  id: string
  role: string
  category: string | null
  moderation_status: string | null
  is_admin: boolean | null
}

interface Winner {
  id: string
  full_name: string | null
  avatar_url: string | null
  category: string | null
}

const categoryLabel = (v: string) => SPECIALIST_CATEGORIES.find((c) => c.value === v)?.label || v
const inputCls =
  'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-3.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50'
const labelCls = 'block text-[10px] uppercase tracking-widest text-zinc-500 mb-2'

function TenderContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )

  const [loading, setLoading] = useState(true)
  const [signedIn, setSignedIn] = useState(true)
  const [me, setMe] = useState<Me | null>(null)
  const [tender, setTender] = useState<Tender | null>(null)
  const [error, setError] = useState('')
  const [justCreated, setJustCreated] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('created') === '1'
  )

  // Клиент
  const [offers, setOffers] = useState<TenderOffer[]>([])
  const [confirmOffer, setConfirmOffer] = useState<TenderOffer | null>(null)
  const [winner, setWinner] = useState<Winner | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  // Специалист
  const [myBid, setMyBid] = useState<TenderBid | null>(null)
  const [price, setPrice] = useState('')
  const [pitch, setPitch] = useState('')
  const [bidSaved, setBidSaved] = useState(false)

  const { user: currentUser } = useCurrentUser()
  const isOwner = Boolean(me && tender && me.id === tender.client_id)
  const isAdmin = Boolean(me?.is_admin)
  const status = tender ? effectiveStatus(tender) : 'open'
  const open = status === 'open'

  const loadOffers = useCallback(async () => {
    const { data, error } = await supabase.rpc('quick_tender_offers', { p_tender_id: id })
    if (error) {
      setActionError(tenderError(error))
      return
    }
    const list = (data || []) as TenderOffer[]
    setOffers(list)
    const won = list.find((o) => o.status === 'won' && o.specialist_id)
    if (won?.specialist_id) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, category')
        .eq('id', won.specialist_id)
        .maybeSingle()
      setWinner((prof as Winner) || null)
    }
  }, [supabase, id])

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setSignedIn(false)
      setLoading(false)
      return
    }
    const [{ data: profile }, { data: t, error: tErr }] = await Promise.all([
      supabase.from('profiles').select('id, role, category, moderation_status, is_admin').eq('id', user.id).maybeSingle(),
      supabase.from('quick_tenders').select('*').eq('id', id).maybeSingle(),
    ])
    const meRow = (profile as Me) || { id: user.id, role: 'client', category: null, moderation_status: null, is_admin: false }
    setMe(meRow)
    if (tErr) {
      setError(tenderError(tErr))
      setLoading(false)
      return
    }
    if (!t) {
      setError('Тендер не найден: он уже закрыт, не относится к вашей категории или первые 24 часа открыт только для Топ и PRO.')
      setLoading(false)
      return
    }
    const tenderRow = t as Tender
    setTender(tenderRow)

    if (tenderRow.client_id === user.id || meRow.is_admin) {
      await loadOffers()
    }
    if (tenderRow.client_id !== user.id) {
      const { data: bid } = await supabase
        .from('quick_tender_bids')
        .select('*')
        .eq('tender_id', id)
        .eq('specialist_id', user.id)
        .maybeSingle()
      if (bid) {
        const b = bid as TenderBid
        setMyBid(b)
        setPrice(String(Number(b.price)))
        setPitch(b.pitch)
      }
    }
    setLoading(false)
  }, [supabase, id, loadOffers])

  useEffect(() => {
    const timer = window.setTimeout(load, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  // Пока тендер открыт, клиент видит новые предложения без перезагрузки
  useEffect(() => {
    if (!isOwner || !open) return
    const timer = window.setInterval(loadOffers, 30000)
    return () => window.clearInterval(timer)
  }, [isOwner, open, loadOffers])

  const handleSelect = async () => {
    if (!confirmOffer) return
    setBusy(true)
    setActionError('')
    const { error } = await supabase.rpc('quick_tender_select', { p_bid_id: confirmOffer.id })
    setBusy(false)
    setConfirmOffer(null)
    if (error) {
      setActionError(tenderError(error))
      return
    }
    notifyTender(id, 'selected')
    setJustCreated(false)
    await load()
  }

  const handleCancel = async () => {
    if (!window.confirm('Отменить тендер? Специалисты больше не смогут присылать предложения.')) return
    setBusy(true)
    setActionError('')
    const { error } = await supabase.rpc('quick_tender_cancel', { p_tender_id: id })
    setBusy(false)
    if (error) {
      setActionError(tenderError(error))
      return
    }
    await load()
  }

  const handleBid = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tender) return
    setActionError('')
    setBidSaved(false)
    const priceNum = Number(price.replace(',', '.'))
    if (!Number.isFinite(priceNum) || priceNum <= 0) return setActionError('Укажите вашу цену')
    if (priceNum < Number(tender.min_price_threshold))
      return setActionError(`Цена не может быть ниже ${formatEuro(tender.min_price_threshold)}`)
    if (!pitch.trim()) return setActionError('Напишите пару слов клиенту')
    setBusy(true)
    const { error } = await supabase.rpc('quick_tender_bid', {
      p_tender_id: id,
      p_price: priceNum,
      p_pitch: pitch.trim(),
    })
    setBusy(false)
    if (error) {
      setActionError(tenderError(error))
      return
    }
    notifyTender(id, 'new_bid')
    setBidSaved(true)
    const { data: bid } = await supabase
      .from('quick_tender_bids')
      .select('*')
      .eq('tender_id', id)
      .eq('specialist_id', me!.id)
      .maybeSingle()
    if (bid) setMyBid(bid as TenderBid)
  }

  if (loading) {
    return <div className="text-center text-xs uppercase tracking-widest text-zinc-500 py-24">Загрузка тендера...</div>
  }

  if (!signedIn) {
    return (
      <div className="rounded-3xl border border-amber-500/30 bg-amber-500/5 p-8 text-center space-y-5">
        <p className="text-zinc-300">Войдите на сайт, чтобы посмотреть тендер.</p>
        <Link
          href={`/auth?next=${encodeURIComponent(`/tenders/${id}`)}`}
          className="inline-block px-8 py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
        >
          Войти
        </Link>
      </div>
    )
  }

  if (error || !tender) {
    return (
      <div className="space-y-6 text-center">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-8 text-sm text-zinc-400">{error}</div>
        <Link href="/tenders" className="text-xs uppercase tracking-widest text-amber-400 hover:text-amber-300">
          ← Все тендеры
        </Link>
      </div>
    )
  }

  const specialistCanBid =
    !isOwner &&
    me?.role === 'specialist' &&
    me.moderation_status === 'approved' &&
    (parseCategories(me.category).includes(tender.category) || Boolean(tender.pro_only))
  const wonOffer = offers.find((o) => o.status === 'won')
  // Ранний доступ Топ и PRO: первые 24 часа тендер видят только они
  const earlyLeft = earlyHoursLeft(tender.created_at)
  const showEarly = specialistCanBid && !tender.pro_only && open && earlyLeft > 0 && isTop(currentUser?.membership)
  const minPrice = Number(tender.min_price_threshold)

  return (
    <div className="space-y-8">
      {justCreated && open && (
        <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-5 text-sm text-emerald-200">
          <Icon name="check" className="az-ii" /> Тендер опубликован! Специалисты категории «{categoryLabel(tender.category)}» получили уведомление. Предложения
          появятся ниже — мы также напишем вам в Telegram, если он подключён в кабинете.
        </div>
      )}

      {/* Карточка тендера */}
      <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-amber-200 tracking-wide">
            {tender.pro_only && (
              <span className="mr-2 px-2.5 py-1 rounded-full text-[10px] uppercase tracking-wider bg-gradient-to-r from-amber-300 to-amber-400 text-zinc-950 font-bold">
                <Icon name="lock" className="az-ii" /> Закрытый проект · только PRO
              </span>
            )}
            <Icon name="bolt" className="az-ii" /> {categoryLabel(tender.category)}
          </span>
          <span className={`inline-block px-3 py-1 rounded-full border text-[10px] uppercase tracking-widest ${TENDER_STATUS_STYLES[status]}`}>
            {TENDER_STATUS_LABELS[status]}
            {open ? ` · ${timeLeft(tender.expires_at)}` : ''}
          </span>
        </div>
        <h1 className="text-2xl md:text-3xl font-light text-zinc-100">
          {formatEventDate(tender.event_date)} · {tender.location}
        </h1>
        <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{tender.description}</p>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-2xl bg-zinc-950/60 border border-zinc-800 p-4">
            <div className={labelCls}>Бюджет клиента</div>
            <div className="text-xl text-amber-100">{formatEuro(tender.budget)}</div>
          </div>
          <div className="rounded-2xl bg-zinc-950/60 border border-zinc-800 p-4">
            <div className={labelCls}>Минимальная ставка</div>
            <div className="text-xl text-zinc-200">{formatEuro(minPrice)}</div>
          </div>
        </div>
      </div>

      {showEarly && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
          <Icon name="task" className="az-ii" /> Ранний доступ Топ: вы видите этот тендер раньше остальных специалистов. Им он откроется примерно через {earlyLeft} ч.
        </div>
      )}

      {actionError && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-300">{actionError}</div>
      )}

      {/* ===== Клиент (и администратор): предложения ===== */}
      {(isOwner || isAdmin) && (
        <section className="space-y-5">
          {status === 'selected' && wonOffer && (
            <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-6 space-y-4">
              <div className="text-emerald-200">🏆 Вы выбрали предложение №{wonOffer.offer_no} за {formatEuro(wonOffer.price)}</div>
              {winner && (
                <div className="flex items-center gap-4">
                  {winner.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={winner.avatar_url} alt="" className="w-14 h-14 rounded-full object-cover border border-zinc-700" />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-zinc-800" />
                  )}
                  <div>
                    <div className="text-zinc-100">{winner.full_name || 'Специалист'}</div>
                    <Link href={`/specialist/${winner.id}`} className="text-xs text-amber-400 hover:text-amber-300">
                      Профиль специалиста →
                    </Link>
                  </div>
                </div>
              )}
              {isOwner && (
                <>
                  <p className="text-sm text-zinc-400">
                    Заявка уже создана и специалист её получил. Обсудите детали в чате в личном кабинете.
                  </p>
                  <Link
                    href="/dashboard"
                    className="inline-block px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
                  >
                    Открыть чат с исполнителем
                  </Link>
                </>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-light text-amber-100">Предложения · {offers.length}</h2>
            {open && (
              <button
                type="button"
                onClick={loadOffers}
                className="text-xs uppercase tracking-widest text-zinc-500 hover:text-amber-300"
              >
                Обновить
              </button>
            )}
          </div>
          {open && isOwner && (
            <p className="text-sm text-zinc-500">
              Предложения показаны без имён, чтобы вы выбирали по сути: цене и подходу. Имя и профиль исполнителя откроются
              после выбора.
            </p>
          )}

          {offers.length === 0 ? (
            <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-10 text-center text-sm text-zinc-500">
              {open ? 'Пока предложений нет. Обычно первые приходят в течение нескольких часов.' : 'Предложений не было.'}
            </div>
          ) : (
            <div className="grid gap-4">
              {offers.map((o) => (
                <div
                  key={o.id}
                  className={`rounded-3xl border p-6 space-y-4 ${
                    o.status === 'won' ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-zinc-800/80 bg-zinc-900/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs uppercase tracking-widest text-zinc-500">Предложение №{o.offer_no}</span>
                    <span className="text-2xl font-light text-amber-100">{formatEuro(o.price)}</span>
                  </div>
                  <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">{o.pitch}</p>
                  {isAdmin && !isOwner && o.specialist_id && (
                    <Link href={`/specialist/${o.specialist_id}`} className="text-xs text-zinc-500 hover:text-amber-300">
                      Специалист (видно только администратору) →
                    </Link>
                  )}
                  {isOwner && open && (
                    <button
                      type="button"
                      onClick={() => setConfirmOffer(o)}
                      disabled={busy}
                      className="px-6 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
                    >
                      Выбрать предложение
                    </button>
                  )}
                  {o.status === 'won' && <div className="text-xs text-emerald-300 uppercase tracking-widest">Выбрано</div>}
                </div>
              ))}
            </div>
          )}

          {isAdmin && wonOffer && (
            <div className="text-sm text-zinc-500">
              Комиссия платформы {TENDER_COMMISSION_PERCENT}%:{' '}
              <span className="text-amber-200">{formatEuro((Number(wonOffer.price) * TENDER_COMMISSION_PERCENT) / 100)}</span>
            </div>
          )}

          {isOwner && open && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={busy}
              className="text-xs uppercase tracking-widest text-zinc-600 hover:text-red-400 transition"
            >
              Отменить тендер
            </button>
          )}
        </section>
      )}

      {/* ===== Специалист: свой отклик ===== */}
      {!isOwner && !isAdmin && me?.role !== 'specialist' && (
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
          Откликаться на тендеры могут только специалисты.
        </div>
      )}

      {!isOwner && me?.role === 'specialist' && (
        <section className="space-y-5">
          {myBid && myBid.status === 'won' && (
            <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-6 space-y-4">
              <div className="text-emerald-200">🏆 Клиент выбрал ваше предложение за {formatEuro(myBid.price)}!</div>
              <p className="text-sm text-zinc-400">
                Заявка уже в вашем кабинете и в CRM. Напишите клиенту в чате, чтобы обсудить детали.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/dashboard"
                  className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
                >
                  Открыть заявку и чат
                </Link>
                <Link
                  href="/dashboard/crm"
                  className="px-6 py-3 bg-zinc-900 border border-zinc-800 hover:border-amber-500/50 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition"
                >
                  CRM
                </Link>
              </div>
            </div>
          )}
          {myBid && myBid.status === 'rejected' && (
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
              {status === 'cancelled' ? 'Клиент отменил тендер.' : 'Клиент выбрал другое предложение.'} Спасибо за отклик!
            </div>
          )}
          {!open && (!myBid || myBid.status === 'submitted') && (
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
              Приём предложений закрыт.
            </div>
          )}

          {open && specialistCanBid && (
            <form onSubmit={handleBid} className="rounded-3xl border border-amber-500/20 bg-zinc-900/50 p-6 md:p-8 space-y-5">
              <div>
                <h2 className="text-xl font-light text-amber-100">{myBid ? 'Ваш отклик' : 'Предложить свою цену'}</h2>
                <p className="text-sm text-zinc-500 mt-1">
                  Один отклик на тендер — его можно менять, пока тендер открыт. Другие специалисты ваш отклик не видят, а
                  клиент видит только цену и текст, без имени.
                </p>
              </div>
              <label className="block">
                <span className={labelCls}>Ваша цена, € (от {formatEuro(minPrice)})</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={minPrice}
                  step="1"
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value)
                    setBidSaved(false)
                  }}
                  placeholder={String(Number(tender.budget))}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className={labelCls}>Коротко о предложении</span>
                <textarea
                  value={pitch}
                  onChange={(e) => {
                    setPitch(e.target.value)
                    setBidSaved(false)
                  }}
                  rows={4}
                  maxLength={600}
                  placeholder="Что входит в цену, опыт с похожими событиями, почему именно вы."
                  className={`${inputCls} resize-none`}
                />
                <span className="block text-right text-[10px] text-zinc-600 mt-1">{pitch.length} / 600</span>
              </label>
              <p className="text-xs text-zinc-500">
                Комиссия платформы — {TENDER_COMMISSION_PERCENT}% от суммы, если клиент выберет ваше предложение.
              </p>
              {bidSaved && <div className="text-sm text-emerald-300"><Icon name="check" className="az-ii" /> Отклик сохранён. Клиент получит уведомление.</div>}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
              >
                {busy ? 'Сохраняем...' : myBid ? 'Обновить отклик' : 'Отправить отклик'}
              </button>
            </form>
          )}

          {open && !specialistCanBid && (
            <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 text-sm text-zinc-400">
              {me?.moderation_status !== 'approved'
                ? 'Откликаться можно после того, как администратор одобрит вашу анкету.'
                : 'Этот тендер не относится к вашим категориям.'}
            </div>
          )}
        </section>
      )}

      {/* Подтверждение выбора */}
      {confirmOffer && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-5">
            <h3 className="text-lg font-light text-amber-100">Выбрать предложение №{confirmOffer.offer_no}?</h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Цена: <span className="text-zinc-100">{formatEuro(confirmOffer.price)}</span>. Тендер закроется, специалист
              получит заявку с вашим именем и телефоном, а у вас откроется чат с ним. Изменить выбор потом нельзя.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleSelect}
                disabled={busy}
                className="flex-1 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
              >
                {busy ? 'Выбираем...' : 'Да, выбрать'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmOffer(null)}
                disabled={busy}
                className="flex-1 py-3 bg-zinc-900 border border-zinc-800 rounded-full text-xs uppercase tracking-wider text-zinc-300"
              >
                Назад
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function TenderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="px-4 py-6 md:p-16 space-y-8 max-w-3xl mx-auto w-full">
        <Suspense fallback={<div className="text-center text-xs uppercase tracking-widest text-zinc-500 py-24">Загрузка...</div>}>
          <TenderContent params={params} />
        </Suspense>
      </div>
      <Footer />
    </main>
  )
}
