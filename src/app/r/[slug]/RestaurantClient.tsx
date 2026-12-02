'use client'

import { createBrowserClient } from '@supabase/ssr'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Footer from '@/components/Footer'
import {
  ALLERGENS,
  BANQUET_NEEDS,
  DISH_TAGS,
  RESTAURANT_COLUMNS,
  formatEuro,
  formatEventDate,
  instagramUrl,
  priceLevel,
  restaurantError,
  safeUrl,
  type MenuItem,
  type MenuSection,
  type Restaurant,
  type RestaurantEvent,
  type RestaurantReview,
} from '@/lib/restaurants'

interface Data {
  restaurant: Restaurant
  sections: MenuSection[]
  items: MenuItem[]
  reviews: RestaurantReview[]
  events: RestaurantEvent[]
  specialists: { id: string; full_name: string | null; category: string | null }[]
}

const TAG_MAP = Object.fromEntries(DISH_TAGS.map((t) => [t.id, t]))
const ALLERGEN_MAP = Object.fromEntries(ALLERGENS.map((a) => [a.id, a]))

function Stars({ value, size = 'text-base' }: { value: number; size?: string }) {
  return (
    <span className={`${size} tracking-tight`} aria-label={`${value} из 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= Math.round(value) ? 'text-amber-400' : 'text-zinc-700'}>
          ★
        </span>
      ))}
    </span>
  )
}

export default function RestaurantClient({ slug, initial }: { slug: string; initial: Data | null }) {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [data, setData] = useState<Data | null>(initial)
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState('')
  const [userId, setUserId] = useState<string | null>(null)
  const [myName, setMyName] = useState('')
  const [showLegend, setShowLegend] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)

  // Режим стола (гость отсканировал QR)
  const [tableToken, setTableToken] = useState<string | null>(null)
  const [tableNumber, setTableNumber] = useState<number | null>(null)
  const [billOpen, setBillOpen] = useState(false)
  const [callState, setCallState] = useState<{ kind: 'ok' | 'wait' | 'err'; text: string } | null>(null)
  const [calling, setCalling] = useState(false)

  // Отзыв
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [reviewSaving, setReviewSaving] = useState(false)
  const [reviewDone, setReviewDone] = useState(false)
  const [reviewError, setReviewError] = useState('')
  const [askRating, setAskRating] = useState(false)

  // Банкет
  const [banquetOpen, setBanquetOpen] = useState(false)

  const load = useCallback(async () => {
    const { data: r, error: rErr } = await supabase.from('restaurants').select(RESTAURANT_COLUMNS).eq('slug', slug).maybeSingle()
    if (rErr) {
      if (!initial) setError(restaurantError(rErr))
      setLoading(false)
      return
    }
    if (!r) {
      setLoading(false)
      return
    }
    const restaurant = r as unknown as Restaurant
    const [{ data: sections }, { data: items }, { data: reviews }, { data: events }] = await Promise.all([
      supabase.from('menu_sections').select('*').eq('restaurant_id', restaurant.id).order('sort_order').order('created_at'),
      supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id).eq('is_active', true).order('sort_order').order('created_at'),
      supabase.from('restaurant_reviews').select('*').eq('restaurant_id', restaurant.id).order('created_at', { ascending: false }).limit(100),
      supabase
        .from('restaurant_events')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .eq('is_active', true)
        .gte('starts_at', new Date(Date.now() - 6 * 3600 * 1000).toISOString())
        .order('starts_at')
        .limit(20),
    ])
    const ids = [...new Set(((events || []) as RestaurantEvent[]).flatMap((e) => e.specialist_ids || []))]
    let specialists: Data['specialists'] = []
    if (ids.length) {
      const { data: profs } = await supabase.from('profiles').select('id, full_name, category').in('id', ids)
      specialists = profs || []
    }
    setData({
      restaurant,
      sections: (sections || []) as MenuSection[],
      items: (items || []) as MenuItem[],
      reviews: (reviews || []) as RestaurantReview[],
      events: (events || []) as RestaurantEvent[],
      specialists,
    })
    setLoading(false)
  }, [supabase, slug, initial])

  useEffect(() => {
    load()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      setUserId(user.id)
      const { data: prof } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
      setMyName(prof?.full_name || '')
    })
  }, [load, supabase])

  // Код стола из QR: берём из адреса и запоминаем на время визита
  useEffect(() => {
    let token: string | null = null
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('t')
      const key = `azukita-table-${slug}`
      if (fromUrl && /^[0-9a-f]{32}$/.test(fromUrl)) {
        sessionStorage.setItem(key, fromUrl)
        token = fromUrl
        // Убираем код из адреса, чтобы гость случайно не поделился ссылкой со столом
        window.history.replaceState(null, '', window.location.pathname + window.location.hash)
      } else {
        token = sessionStorage.getItem(key)
      }
    } catch {
      // браузер без sessionStorage — режим стола только по ссылке
    }
    if (!token) return
    fetch(`/api/restaurants/call?t=${token}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.table && j.slug === slug) {
          setTableToken(token)
          setTableNumber(j.table)
        }
      })
      .catch(() => null)
  }, [slug])

  // Если гость уже оставлял отзыв — подставляем его
  useEffect(() => {
    if (!userId || !data) return
    const mine = data.reviews.find((r) => r.user_id === userId)
    if (mine) {
      setRating(mine.rating)
      setComment(mine.comment || '')
    }
  }, [userId, data])

  const call = async (kind: 'waiter' | 'bill_cash' | 'bill_card') => {
    if (!tableToken || calling) return
    setCalling(true)
    setCallState(null)
    setBillOpen(false)
    try {
      const res = await fetch('/api/restaurants/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tableToken, kind }),
      })
      const j = await res.json().catch(() => null)
      if (j?.ok) {
        const what = kind === 'waiter' ? 'Официант уже идёт к вам' : 'Счёт скоро принесут'
        setCallState({
          kind: 'ok',
          text: j.delivered ? `✅ ${what}!` : `✅ Запрос отправлен. Если никто не подошёл, позовите официанта рукой 🙂`,
        })
        if (kind !== 'waiter') setTimeout(() => setAskRating(true), 1200)
      } else if (j?.reason === 'too_soon') {
        const m = Math.floor(j.wait / 60)
        const s = j.wait % 60
        setCallState({ kind: 'wait', text: `Вызов уже отправлен. Повторить можно через ${m ? `${m} мин ` : ''}${s} сек.` })
      } else {
        setCallState({ kind: 'err', text: 'Не получилось отправить. Позовите официанта рукой, пожалуйста.' })
      }
    } catch {
      setCallState({ kind: 'err', text: 'Нет связи. Позовите официанта рукой, пожалуйста.' })
    }
    setCalling(false)
  }

  const saveReview = async () => {
    if (!data || !userId) return
    if (rating < 1) {
      setReviewError('Поставьте оценку от 1 до 5 звёзд')
      return
    }
    setReviewSaving(true)
    setReviewError('')
    const { error } = await supabase.from('restaurant_reviews').upsert(
      {
        restaurant_id: data.restaurant.id,
        user_id: userId,
        author_name: (myName || 'Гость').slice(0, 60),
        rating,
        comment: comment.trim() || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'restaurant_id,user_id' }
    )
    setReviewSaving(false)
    if (error) {
      setReviewError(restaurantError(error))
      return
    }
    setReviewDone(true)
    load()
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка ресторана...
      </div>
    )
  }

  if (!data) {
    return (
      <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col items-center justify-center gap-6 p-6 text-center">
        <p className="text-zinc-400">{error || 'Ресторан не найден или пока скрыт.'}</p>
        <Link href="/restaurants" className="px-6 py-3 bg-amber-500 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
          Все рестораны
        </Link>
      </main>
    )
  }

  const r = data.restaurant
  const avg = data.reviews.length ? data.reviews.reduce((a, x) => a + x.rating, 0) / data.reviews.length : 0
  const dishesOfDay = data.items.filter((i) => i.is_dish_of_day)
  const grouped: { section: MenuSection | null; items: MenuItem[] }[] = data.sections
    .map((s) => ({ section: s, items: data.items.filter((i) => i.section_id === s.id) }))
    .filter((g) => g.items.length > 0)
  const loose = data.items.filter((i) => !i.section_id || !data.sections.some((s) => s.id === i.section_id))
  if (loose.length) grouped.push({ section: null, items: loose })
  const specName = (id: string) => data.specialists.find((s) => s.id === id)
  const isOwner = userId && r.owner_id === userId
  const ig = instagramUrl(r.instagram)
  const site = safeUrl(r.website)
  const maps = safeUrl(r.google_maps_url) || (r.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.name}, ${r.address}`)}` : null)
  const googleReview = safeUrl(r.google_review_url)
  const loginHref = `/auth?next=${encodeURIComponent(`/r/${slug}`)}`

  const chipNav = 'px-4 py-2 rounded-full border border-zinc-800 bg-zinc-950/80 text-[11px] uppercase tracking-wider text-zinc-300 hover:border-amber-500/50 whitespace-nowrap'

  return (
    <main className={`min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between ${tableNumber ? 'pb-36' : ''}`}>
      <div className="px-4 py-6 md:p-12 space-y-8 max-w-4xl mx-auto w-full">
        <div className="flex items-center justify-between gap-3">
          <Link href="/restaurants" className="py-3 -my-3 text-xs uppercase tracking-widest text-zinc-500 hover:text-amber-400">
            ← Рестораны AZUKITA
          </Link>
          {isOwner && (
            <Link href={`/restaurant/${r.id}`} className="text-xs uppercase tracking-wider text-amber-300 underline underline-offset-4">
              Управление
            </Link>
          )}
        </div>

        {/* Обложка */}
        <div className="relative overflow-hidden rounded-3xl border border-zinc-800 min-h-[260px] md:min-h-[340px] flex items-end">
          {r.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.cover_url} alt={r.name} className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-amber-500/20 via-zinc-900 to-zinc-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/50 to-transparent" />
          <div className="relative p-6 md:p-10 space-y-3 w-full">
            {r.is_featured && (
              <span className="inline-block px-3 py-1 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-bold uppercase tracking-widest">
                ★ Выбор AZUKITA
              </span>
            )}
            <h1 className="text-3xl md:text-5xl font-light text-amber-100 leading-tight">{r.name}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-300">
              {r.cuisine && <span>{r.cuisine}</span>}
              {r.city && <span>· {r.city}</span>}
              {r.price_level && <span className="text-amber-300">· {priceLevel(r.price_level)}</span>}
              {data.reviews.length > 0 && (
                <a href="#reviews" className="flex items-center gap-1.5">
                  · <Stars value={avg} size="text-sm" /> <b className="text-amber-200">{avg.toFixed(1)}</b>
                  <span className="text-zinc-500">({data.reviews.length})</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {!r.is_published && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            Страница скрыта: её видите только вы и администратор.
          </div>
        )}

        {/* Навигация по странице */}
        <nav className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
          {data.items.length > 0 && <a href="#menu" className={chipNav}>🍽 Меню</a>}
          {data.events.length > 0 && <a href="#events" className={chipNav}>🎉 Афиша</a>}
          <a href="#reviews" className={chipNav}>⭐ Отзывы</a>
          <a href="#info" className={chipNav}>📍 Как добраться</a>
          <button type="button" onClick={() => setBanquetOpen(true)} className="px-4 py-2 rounded-full bg-amber-500 text-zinc-950 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap">
            🥂 Банкет
          </button>
        </nav>

        {r.description && <p className="text-zinc-300 leading-relaxed whitespace-pre-line">{r.description}</p>}

        {r.photos?.length > 0 && (
          <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 snap-x">
            {r.photos.map((p) => (
              <button key={p} type="button" onClick={() => setPhoto(p)} className="shrink-0 snap-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" className="h-40 md:h-52 w-auto rounded-2xl border border-zinc-800 object-cover" />
              </button>
            ))}
          </div>
        )}

        {/* Блюдо дня */}
        {dishesOfDay.length > 0 && (
          <section className="rounded-3xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 to-zinc-900/40 p-5 md:p-6 space-y-3">
            <h2 className="text-xs uppercase tracking-[0.2em] text-amber-400 font-bold">⭐ Блюдо дня</h2>
            {dishesOfDay.map((i) => (
              <div key={i.id} className="flex items-center gap-4">
                {i.photo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={i.photo_url} alt={i.name} className="w-20 h-20 rounded-2xl object-cover shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-lg text-amber-100">{i.name}</div>
                  {i.description && <p className="text-sm text-zinc-400">{i.description}</p>}
                </div>
                <div className="text-amber-300 font-bold whitespace-nowrap">{formatEuro(i.price)}</div>
              </div>
            ))}
          </section>
        )}

        {/* Меню */}
        {grouped.length > 0 && (
          <section id="menu" className="space-y-6 scroll-mt-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-2xl font-light text-amber-100">Меню</h2>
              <button type="button" onClick={() => setShowLegend((v) => !v)} className="text-xs text-zinc-400 underline underline-offset-4">
                {showLegend ? 'Скрыть значки' : 'Что значат значки?'}
              </button>
            </div>
            {showLegend && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-zinc-400">
                {[...DISH_TAGS, ...ALLERGENS].map((t) => (
                  <span key={t.id}>
                    {t.icon} {t.label}
                  </span>
                ))}
                <span className="col-span-2 md:col-span-4 text-zinc-500 mt-1">
                  Аллергены отмечены серым под названием блюда. Если у вас аллергия, обязательно уточните у официанта.
                </span>
              </div>
            )}
            {grouped.length > 1 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sticky top-0 z-10 bg-[#0a0a0a]/95 py-2 backdrop-blur">
                {grouped.map((g) => (
                  <a key={g.section?.id || 'other'} href={`#sec-${g.section?.id || 'other'}`} className={chipNav}>
                    {g.section?.name || 'Другое'}
                  </a>
                ))}
              </div>
            )}
            {grouped.map((g) => (
              <div key={g.section?.id || 'other'} id={`sec-${g.section?.id || 'other'}`} className="space-y-3 scroll-mt-16">
                <h3 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">{g.section?.name || 'Другое'}</h3>
                <div className="divide-y divide-zinc-800/70 rounded-3xl border border-zinc-800 bg-zinc-900/30">
                  {g.items.map((i) => (
                    <div key={i.id} className={`flex gap-4 p-4 ${i.is_sold_out ? 'opacity-45' : ''}`}>
                      {i.photo_url && (
                        <button type="button" onClick={() => setPhoto(i.photo_url)} className="shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={i.photo_url} alt={i.name} className="w-20 h-20 md:w-24 md:h-24 rounded-2xl object-cover" />
                        </button>
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="text-zinc-100">
                            {i.name}{' '}
                            {i.tags.map((t) => (
                              <span key={t} title={TAG_MAP[t]?.label}>
                                {TAG_MAP[t]?.icon}
                              </span>
                            ))}
                          </div>
                          <div className="text-amber-300 whitespace-nowrap">{formatEuro(i.price)}</div>
                        </div>
                        {i.description && <p className="text-sm text-zinc-400 leading-snug">{i.description}</p>}
                        {i.allergens.length > 0 && (
                          <p className="text-[11px] text-zinc-500">
                            {i.allergens.map((a) => `${ALLERGEN_MAP[a]?.icon || ''} ${ALLERGEN_MAP[a]?.label || a}`).join(' · ')}
                          </p>
                        )}
                        {i.is_sold_out && (
                          <span className="inline-block text-[10px] uppercase tracking-widest text-red-300 border border-red-500/30 rounded-full px-2 py-0.5">
                            Закончилось
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Афиша */}
        {data.events.length > 0 && (
          <section id="events" className="space-y-4 scroll-mt-6">
            <h2 className="text-2xl font-light text-amber-100">Афиша</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {data.events.map((e) => (
                <div key={e.id} className="rounded-3xl border border-zinc-800 bg-zinc-900/40 overflow-hidden">
                  {e.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.image_url} alt={e.title} className="w-full h-44 object-cover" />
                  )}
                  <div className="p-5 space-y-2">
                    <div className="text-[11px] uppercase tracking-widest text-amber-400">{formatEventDate(e.starts_at)}</div>
                    <div className="text-lg text-zinc-100">{e.title}</div>
                    {e.specialist_ids.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {e.specialist_ids.map((id) => {
                          const s = specName(id)
                          if (!s) return null
                          return (
                            <Link key={id} href={`/specialist/${id}`} className="text-xs px-3 py-1 rounded-full border border-amber-500/40 text-amber-200 hover:border-amber-400">
                              🎤 {s.full_name}
                            </Link>
                          )
                        })}
                      </div>
                    )}
                    {e.description && <p className="text-sm text-zinc-400 whitespace-pre-line">{e.description}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Банкет */}
        <section className="rounded-3xl border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-zinc-900/60 to-zinc-900/40 p-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="text-center md:text-left">
            <div className="text-lg text-amber-100">🥂 Праздник или банкет в {r.name}?</div>
            <p className="text-sm text-zinc-400 mt-1">Оставьте заявку — ресторан свяжется с вами. Подберём ведущего, DJ, фотографа и декор.</p>
          </div>
          <button type="button" onClick={() => setBanquetOpen(true)} className="shrink-0 px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
            Заявка на банкет
          </button>
        </section>

        {/* Отзывы */}
        <section id="reviews" className="space-y-4 scroll-mt-6">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-2xl font-light text-amber-100">Отзывы гостей</h2>
            {data.reviews.length > 0 && (
              <div className="text-right">
                <div className="text-2xl text-amber-200">{avg.toFixed(1)}</div>
                <Stars value={avg} size="text-sm" />
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-3">
            {reviewDone ? (
              <div className="space-y-3 text-center">
                <p className="text-amber-100">Спасибо за оценку! 🙏</p>
                {googleReview && (
                  <>
                    <p className="text-sm text-zinc-400">Ресторану очень поможет ваш отзыв и в Google.</p>
                    <a href={googleReview} target="_blank" rel="noopener noreferrer" className="inline-block px-6 py-3 bg-white text-zinc-900 font-bold rounded-full text-xs uppercase tracking-wider">
                      Оставить отзыв в Google
                    </a>
                  </>
                )}
              </div>
            ) : !userId ? (
              <p className="text-sm text-zinc-400 text-center">
                <Link href={loginHref} className="text-amber-300 underline underline-offset-4">Войдите</Link>, чтобы оценить ресторан. Это займёт минуту.
              </p>
            ) : isOwner ? (
              <p className="text-sm text-zinc-500 text-center">Свой ресторан оценить нельзя 🙂</p>
            ) : (
              <>
                <div className="text-sm text-zinc-300">Как вам у нас?</div>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setRating(n)} className={`text-4xl leading-none ${n <= rating ? 'text-amber-400' : 'text-zinc-700'}`} aria-label={`${n} звёзд`}>
                      ★
                    </button>
                  ))}
                </div>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder="Пара слов о кухне, обслуживании, атмосфере (необязательно)"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-amber-500/50"
                />
                {reviewError && <p className="text-sm text-red-400">{reviewError}</p>}
                <button type="button" disabled={reviewSaving} onClick={saveReview} className="px-6 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
                  {reviewSaving ? 'Сохраняем...' : 'Оценить'}
                </button>
              </>
            )}
          </div>

          {data.reviews.map((rv) => (
            <div key={rv.id} className="rounded-2xl border border-zinc-800/70 bg-zinc-900/20 p-4 space-y-1">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-zinc-200">{rv.author_name}</span>
                <Stars value={rv.rating} size="text-xs" />
              </div>
              {rv.comment && <p className="text-sm text-zinc-400 whitespace-pre-line">{rv.comment}</p>}
              <div className="text-[10px] text-zinc-600">{new Date(rv.created_at).toLocaleDateString('ru-RU')}</div>
            </div>
          ))}
        </section>

        {/* Контакты */}
        <section id="info" className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-4 scroll-mt-6">
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Адрес и часы работы</h2>
          {r.address && <p className="text-zinc-200">📍 {r.address}{r.city ? `, ${r.city}` : ''}</p>}
          {r.hours && <p className="text-zinc-300 whitespace-pre-line text-sm">🕒 {r.hours}</p>}
          <div className="flex flex-wrap gap-2">
            {maps && <a href={maps} target="_blank" rel="noopener noreferrer" className={chipNav}>🗺 Маршрут</a>}
            {r.phone && <a href={`tel:${r.phone.replace(/[^\d+]/g, '')}`} className={chipNav}>📞 {r.phone}</a>}
            {ig && <a href={ig} target="_blank" rel="noopener noreferrer" className={chipNav}>📸 Instagram</a>}
            {site && <a href={site} target="_blank" rel="noopener noreferrer" className={chipNav}>🌐 Сайт</a>}
          </div>
        </section>
      </div>

      <Footer />

      {/* Панель стола: появляется только после сканирования QR */}
      {tableNumber && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-zinc-950/95 backdrop-blur border-t border-amber-500/30 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <div className="max-w-4xl mx-auto space-y-2">
            {callState && (
              <p className={`text-center text-sm ${callState.kind === 'ok' ? 'text-emerald-400' : callState.kind === 'wait' ? 'text-amber-300' : 'text-red-400'}`}>
                {callState.text}
              </p>
            )}
            {billOpen ? (
              <div className="grid grid-cols-3 gap-2">
                <button type="button" disabled={calling} onClick={() => call('bill_cash')} className="py-3.5 rounded-full bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-wider">
                  💶 Наличные
                </button>
                <button type="button" disabled={calling} onClick={() => call('bill_card')} className="py-3.5 rounded-full bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-wider">
                  💳 Карта
                </button>
                <button type="button" onClick={() => setBillOpen(false)} className="py-3.5 rounded-full border border-zinc-700 text-zinc-300 text-xs uppercase tracking-wider">
                  Назад
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="shrink-0 px-3 py-3.5 rounded-full bg-zinc-900 border border-zinc-800 text-xs text-amber-200 font-bold">Стол {tableNumber}</span>
                <button type="button" disabled={calling} onClick={() => call('waiter')} className="flex-1 py-3.5 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-bold text-xs uppercase tracking-wider">
                  🙋 Позвать официанта
                </button>
                <button type="button" disabled={calling} onClick={() => setBillOpen(true)} className="flex-1 py-3.5 rounded-full border border-amber-500/50 text-amber-100 font-bold text-xs uppercase tracking-wider">
                  🧾 Счёт
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Просьба оценить после счёта */}
      {askRating && !reviewDone && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end md:items-center justify-center p-4" onClick={() => setAskRating(false)}>
          <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4 text-center" onClick={(e) => e.stopPropagation()}>
            <div className="text-xl text-amber-100">Спасибо, что были у нас! 🙏</div>
            <p className="text-sm text-zinc-400">Оцените визит — это займёт 10 секунд и очень поможет ресторану.</p>
            <a href="#reviews" onClick={() => setAskRating(false)} className="block py-3.5 rounded-full bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-wider">
              ★ Оценить
            </a>
            {googleReview && (
              <a href={googleReview} target="_blank" rel="noopener noreferrer" className="block py-3.5 rounded-full bg-white text-zinc-900 font-bold text-xs uppercase tracking-wider">
                Отзыв в Google
              </a>
            )}
            <button type="button" onClick={() => setAskRating(false)} className="text-xs text-zinc-500 underline">
              Не сейчас
            </button>
          </div>
        </div>
      )}

      {photo && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setPhoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" className="max-w-full max-h-full rounded-2xl" />
        </div>
      )}

      {banquetOpen && (
        <BanquetModal
          restaurant={r}
          userId={userId}
          defaultName={myName}
          loginHref={loginHref}
          onClose={() => setBanquetOpen(false)}
        />
      )}
    </main>
  )
}

function BanquetModal({
  restaurant,
  userId,
  defaultName,
  loginHref,
  onClose,
}: {
  restaurant: Restaurant
  userId: string | null
  defaultName: string
  loginHref: string
  onClose: () => void
}) {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [name, setName] = useState(defaultName)
  const [phone, setPhone] = useState('')
  const [date, setDate] = useState('')
  const [guests, setGuests] = useState('')
  const [occasion, setOccasion] = useState('')
  const [budget, setBudget] = useState('')
  const [needs, setNeeds] = useState<string[]>([])
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [err, setErr] = useState('')

  const submit = async () => {
    if (!userId) return
    const g = parseInt(guests, 10)
    if (!name.trim() || phone.trim().length < 5 || !date || !g || g < 1) {
      setErr('Заполните имя, телефон, дату и число гостей')
      return
    }
    setSaving(true)
    setErr('')
    const { data, error } = await supabase
      .from('banquet_requests')
      .insert({
        restaurant_id: restaurant.id,
        user_id: userId,
        client_name: name.trim(),
        client_phone: phone.trim(),
        event_date: date,
        guests: g,
        occasion: occasion.trim() || null,
        budget: budget.trim() || null,
        needs,
        message: message.trim() || null,
      })
      .select('id')
      .single()
    if (error || !data) {
      setSaving(false)
      setErr(restaurantError(error) || 'Не получилось отправить')
      return
    }
    await fetch('/api/restaurants/notify-banquet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ banquetId: data.id }),
    }).catch(() => null)
    setSaving(false)
    setDone(true)
  }

  const input = 'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-amber-500/50'

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end md:items-center justify-center p-0 md:p-4" onClick={onClose}>
      <div
        className="w-full md:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl md:rounded-3xl border border-zinc-800 bg-zinc-950 p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl text-amber-100">🥂 Банкет в {restaurant.name}</h2>
          <button type="button" onClick={onClose} className="text-zinc-500 text-2xl leading-none px-2" aria-label="Закрыть">
            ×
          </button>
        </div>
        {done ? (
          <div className="space-y-4 text-center py-6">
            <p className="text-amber-100">Заявка отправлена! ✅</p>
            <p className="text-sm text-zinc-400">Ресторан свяжется с вами по телефону. Если отметили специалистов, команда AZUKITA подберёт для вас лучших.</p>
            <button type="button" onClick={onClose} className="px-6 py-3 bg-amber-500 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
              Готово
            </button>
          </div>
        ) : !userId ? (
          <div className="space-y-4 text-center py-6">
            <p className="text-sm text-zinc-400">Чтобы отправить заявку, войдите или зарегистрируйтесь — это займёт минуту.</p>
            <Link href={loginHref} className="inline-block px-6 py-3 bg-amber-500 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
              Войти
            </Link>
          </div>
        ) : (
          <>
            <input className={input} placeholder="Ваше имя" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            <input className={input} placeholder="Телефон / WhatsApp" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} inputMode="tel" />
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[10px] uppercase tracking-widest text-zinc-500">Дата</span>
                <input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] uppercase tracking-widest text-zinc-500">Гостей</span>
                <input type="number" min={1} max={2000} className={input} value={guests} onChange={(e) => setGuests(e.target.value)} />
              </label>
            </div>
            <input className={input} placeholder="Повод: свадьба, день рождения, корпоратив…" value={occasion} onChange={(e) => setOccasion(e.target.value)} maxLength={100} />
            <input className={input} placeholder="Бюджет (необязательно)" value={budget} onChange={(e) => setBudget(e.target.value)} maxLength={60} />
            <div className="space-y-2">
              <div className="text-xs text-zinc-400">Нужны специалисты? AZUKITA подберёт:</div>
              <div className="flex flex-wrap gap-2">
                {BANQUET_NEEDS.map((n) => {
                  const on = needs.includes(n)
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setNeeds((v) => (on ? v.filter((x) => x !== n) : [...v, n]))}
                      className={`px-3 py-2 rounded-full border text-xs ${on ? 'bg-amber-500 text-zinc-950 border-amber-500 font-bold' : 'border-zinc-800 text-zinc-400'}`}
                    >
                      {n}
                    </button>
                  )
                })}
              </div>
            </div>
            <textarea className={input} rows={3} placeholder="Пожелания" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1500} />
            {err && <p className="text-sm text-red-400">{err}</p>}
            <button type="button" disabled={saving} onClick={submit} className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
              {saving ? 'Отправляем...' : 'Отправить заявку'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
