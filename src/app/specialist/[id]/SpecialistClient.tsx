'use client'

import { PROFILE_PUBLIC_COLUMNS } from '@/lib/profileColumns'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import OptimizedPhoto from '@/components/OptimizedPhoto'
import { geographyLabel, type Geography } from '@/lib/geography'
import { LoyaltyBadge, CashbackBlock } from '@/components/Loyalty'
import StatusBadges from '@/components/StatusBadges'
import { fetchMembership, trackProfileEvent, type Membership } from '@/lib/membership'
import { readRefCookie } from '@/lib/referrals'
import { formatPublicCategories, isAzukitaProfile, stripHiddenCategories } from '@/lib/categories'

export interface SpecialistProfile extends Geography {
  id: string
  full_name: string | null
  category: string | null
  price: string | null
  description: string | null
  avatar_url: string | null
  portfolio_images: string[] | null
  is_top: boolean | null
  is_verified: boolean | null
  moderation_status?: string | null
}

export interface ServiceItem {
  id: string
  specialist_id: string
  title: string
  category: string
  city: string | null
  price_label: string | null
  description: string | null
  is_active: boolean
}

export interface ReviewItem {
  id: string
  request_id?: string | null
  author_name: string
  rating: number
  comment: string | null
  created_at: string
}

export interface SpecialistInitialData {
  specialist: SpecialistProfile
  services: ServiceItem[]
  reviews: ReviewItem[]
}

// initial приходит с сервера для одобренных анкет: так страницу видит Google.
// Если его нет (анкета ещё на проверке и её смотрит сам специалист или админ),
// данные загружаются в браузере, как раньше.
export default function SpecialistClient({
  id,
  initial,
}: {
  id: string
  initial: SpecialistInitialData | null
}) {
  const [specialist, setSpecialist] = useState<SpecialistProfile | null>(initial?.specialist ?? null)
  const [services, setServices] = useState<ServiceItem[]>(initial?.services ?? [])
  const [reviews, setReviews] = useState<ReviewItem[]>(initial?.reviews ?? [])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [showAuthPrompt, setShowAuthPrompt] = useState(false)

  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState('')

  // Состояния модального окна заявки / заказа
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedServiceId, setSelectedServiceId] = useState<string>('')
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [city, setCity] = useState('Costa Blanca')
  const [budget, setBudget] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  // Пришли по личной ссылке этого специалиста (/r/<id>)
  const [invited, setInvited] = useState(false)
  const [authChecked, setAuthChecked] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setCurrentUserId(user.id)
      setInvited(readRefCookie() === id)
      setAuthChecked(true)
    })
  }, [])

  // Статус Топ / PRO и счётчик просмотров анкеты (для статистики специалиста)
  const [membership, setMembership] = useState<Membership | null>(null)
  useEffect(() => {
    fetchMembership(supabase, id).then(setMembership)
    trackProfileEvent(supabase, id, 'view')
  }, [id])

  // «Проверенный заказ»: клиент подтвердил, что праздник состоялся (supabase/event-rooms-docs.sql)
  const [verified, setVerified] = useState<Set<string>>(new Set())
  useEffect(() => {
    supabase
      .rpc('verified_review_requests', { p_specialist: id })
      .then(({ data, error }) =>
        setVerified(error ? new Set() : new Set(((data || []) as { request_id: string }[]).map((r) => r.request_id)))
      )
  }, [id])
  const verifiedCount = reviews.filter((r) => r.request_id && verified.has(r.request_id)).length

  // Программа лояльности специалиста (значок «Баллы X%»)
  const [loyaltyPercent, setLoyaltyPercent] = useState<number | null>(null)
  useEffect(() => {
    supabase
      .from('loyalty_programs')
      .select('enabled, percent')
      .eq('specialist_id', id)
      .maybeSingle()
      .then(({ data }) => setLoyaltyPercent(data?.enabled ? data.percent : null))
  }, [id])

  useEffect(() => {
    if (initial) return

    const fetchAll = async () => {
      try {
        setLoading(true)
        setError('')

        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select(PROFILE_PUBLIC_COLUMNS)
          .eq('id', id)
          .single()

        if (profileError || !profileData) {
          setError('Специалист не найден')
          return
        }

        const ownAgency = isAzukitaProfile(id)
        if (!ownAgency && stripHiddenCategories(profileData.category).length === 0) {
          setError('Специалист не найден')
          return
        }

        setSpecialist({
          ...profileData,
          category: ownAgency
            ? (formatPublicCategories(profileData.category) || 'Организация под ключ')
            : formatPublicCategories(profileData.category),
        })

        const { data: servicesData } = await supabase
          .from('services')
          .select('*')
          .eq('specialist_id', id)
          .eq('is_active', true)
          .order('created_at', { ascending: false })

        setServices(servicesData || [])

        const { data: reviewsData } = await supabase
          .from('reviews')
          .select('*')
          .eq('specialist_id', id)
          .order('created_at', { ascending: false })

        setReviews(reviewsData || [])
      } catch {
        setError('Ошибка загрузки профиля специалиста')
      } finally {
        setLoading(false)
      }
    }

    if (id) {
      fetchAll()
    }
  }, [id, initial])

  const openOrderModal = (serviceId = '') => {
    trackProfileEvent(supabase, id, 'contact')
    // Оставлять заявки могут только зарегистрированные пользователи.
    if (!currentUserId) {
      setShowAuthPrompt(true)
      return
    }
    setSelectedServiceId(serviceId)
    setSuccess(false)
    setIsModalOpen(true)
  }

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentUserId) {
      setIsModalOpen(false)
      setShowAuthPrompt(true)
      return
    }
    setSubmitting(true)

    try {
      const chosenService = services.find((s) => s.id === selectedServiceId)
      const servicePrefix = chosenService
        ? `[Услуга: ${chosenService.title}${chosenService.price_label ? ` (${chosenService.price_label})` : ''}] `
        : ''

      const { error: insertError } = await supabase
        .from('requests')
        .insert([
          {
            specialist_id: id,
            client_id: currentUserId,
            service_id: selectedServiceId || null,
            client_name: clientName.trim(),
            client_phone: clientPhone.trim(),
            city: city.trim() || null,
            budget: budget.trim() || null,
            event_date: eventDate,
            message: `${servicePrefix}${message.trim()}`.trim(),
            status: 'new',
          },
        ])

      if (insertError) throw insertError

      // Уведомляем специалиста в Telegram о новой заявке (только факт, без данных клиента)
      fetch('/api/telegram/notify-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ specialistId: id }),
        keepalive: true,
      }).catch(() => {})

      setSuccess(true)
      setClientName('')
      setClientPhone('')
      setBudget('')
      setEventDate('')
      setMessage('')
    } catch (err: unknown) {
      // Ошибки Supabase — обычные объекты, а не Error, поэтому достаём message вручную.
      const msg =
        err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Неизвестная ошибка'
      alert('Ошибка отправки заявки: ' + msg)
    } finally {
      setSubmitting(false)
    }
  }

  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length).toFixed(1)
      : null

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка профиля...
      </div>
    )
  }

  if (error || !specialist) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center text-zinc-100 space-y-4 p-6">
        <div className="text-red-400 text-sm">{error || 'Специалист не найден'}</div>
        <Link
          href="/"
          className="px-6 py-2.5 bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-full"
        >
          На главную
        </Link>
      </div>
    )
  }

  const portfolioList = Array.isArray(specialist.portfolio_images)
    ? specialist.portfolio_images
    : []

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-6 md:p-16">
      <div className="max-w-4xl mx-auto space-y-10">
        {/* Приглашение по личной ссылке: гость видит, зачем регистрироваться; сам специалист — как это выглядит */}
        {authChecked && invited && (!currentUserId || currentUserId === id) && (
          <div className="rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/15 via-zinc-900/80 to-zinc-900/60 p-5 md:p-8 space-y-4">
            {currentUserId === id && (
              <p className="text-[11px] uppercase tracking-widest text-emerald-300/80">
                Так вашу ссылку видит клиент
              </p>
            )}
            <h2 className="text-xl md:text-2xl font-light text-emerald-50">
              👋 {specialist.full_name || 'Специалист'} приглашает вас на AZUKITA PRO
            </h2>
            <ol className="text-sm text-zinc-300 space-y-1.5 list-decimal list-inside">
              <li>Зарегистрируйтесь, это займёт минуту.</li>
              <li>
                Нажмите «Запросить дату» и отправьте заявку: дальше вы общаетесь со специалистом в чате и видите всё в
                личном кабинете.
              </li>
              <li>
                А ещё здесь вы найдёте других проверенных специалистов для своего праздника: фото, видео, ведущих,
                декор и многое другое.
              </li>
            </ol>
            {!currentUserId && (
              <Link
                href={`/auth?mode=signup&role=client&next=${encodeURIComponent(`/specialist/${id}`)}`}
                className="inline-block px-8 py-3.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-full transition"
              >
                Зарегистрироваться
              </Link>
            )}
          </div>
        )}

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl p-5 md:p-12 backdrop-blur-sm shadow-2xl space-y-8">
          <div className="flex flex-col md:flex-row items-center md:items-start gap-8">
            {specialist.avatar_url ? (
              <OptimizedPhoto width={320} height={320} sizes="160px" loading="eager"
                src={specialist.avatar_url}
                decoding="async"
                alt={specialist.full_name || 'Специалист'}
                className="w-32 h-32 md:w-40 md:h-40 rounded-full object-cover border-2 border-amber-500/50 shadow-2xl shrink-0"
              />
            ) : (
              <div className="w-32 h-32 md:w-40 md:h-40 rounded-full bg-zinc-800 flex items-center justify-center text-xs text-zinc-500 border border-zinc-700 shrink-0">
                Нет фото
              </div>
            )}

            <div className="space-y-3 text-center md:text-left flex-1 min-w-0">
              <div className="flex flex-wrap justify-center md:justify-start items-center gap-2">
                <span className="inline-block text-[10px] uppercase tracking-[0.2em] text-amber-400 bg-amber-500/10 px-4 py-1.5 rounded-full border border-amber-500/20 font-medium">
                  {specialist.category || 'Специалист'}
                </span>
                {averageRating && (
                  <span className="inline-block text-[10px] uppercase tracking-wider text-amber-300 bg-zinc-950 px-3 py-1.5 rounded-full border border-zinc-800 font-mono">
                    ★ {averageRating} ({reviews.length})
                  </span>
                )}
              </div>

              <h1 className="text-3xl md:text-4xl font-light tracking-wide text-zinc-100 break-words">
                {specialist.full_name || 'Имя не указано'}
              </h1>
              {geographyLabel(specialist) && <p className="text-sm text-zinc-400">{geographyLabel(specialist)}</p>}

              <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-1">
                <StatusBadges
                  membership={membership}
                  verified={!specialist.moderation_status || specialist.moderation_status === 'approved'}
                  size="md"
                  linkPro
                />
                {loyaltyPercent != null && <LoyaltyBadge percent={loyaltyPercent} />}
              </div>

              <p className="text-emerald-400 font-bold text-lg pt-1 font-mono">
                {specialist.price || 'Цена по запросу'}
              </p>
            </div>
          </div>

          {loyaltyPercent != null && <CashbackBlock percent={loyaltyPercent} price={specialist.price} />}

          <div className="border-t border-zinc-800/80 pt-8 space-y-4">
            <h2 className="text-xs uppercase tracking-[0.2em] text-zinc-500">О программе и услугах</h2>
            <p className="text-zinc-300 font-light leading-relaxed whitespace-pre-wrap text-base">
              {specialist.description || 'Специалист еще не добавил подробное описание своих услуг.'}
            </p>
          </div>

          {/* Пакеты и объявления специалиста */}
          <div className="border-t border-zinc-800/80 pt-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs uppercase tracking-[0.2em] text-zinc-500">
                Пакеты и предложения
              </h2>
              <span className="text-[11px] text-zinc-500 font-mono">{services.length}</span>
            </div>

            {services.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Дополнительные пакеты услуг пока не добавлены — вы можете отправить индивидуальный запрос на нужную дату.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {services.map((srv) => (
                  <div
                    key={srv.id}
                    className="bg-zinc-950/80 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-medium text-amber-100">{srv.title}</h3>
                        <span className="text-sm font-bold text-emerald-400 font-mono whitespace-nowrap">
                          {srv.price_label || 'По запросу'}
                        </span>
                      </div>
                      {srv.city && (
                        <p className="text-[11px] text-zinc-500 uppercase tracking-wider">
                          {srv.city}
                        </p>
                      )}
                      {srv.description && (
                        <p className="text-xs text-zinc-400 leading-relaxed whitespace-pre-line">
                          {srv.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openOrderModal(srv.id)}
                      className="w-full py-2.5 bg-zinc-900 hover:bg-amber-500 text-amber-400 hover:text-zinc-950 border border-amber-500/30 text-xs font-bold uppercase tracking-wider rounded-xl transition"
                    >
                      Выбрать пакет →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Портфолио */}
          {portfolioList.length > 0 && (
            <div className="border-t border-zinc-800/80 pt-8 space-y-4">
              <h2 className="text-xs uppercase tracking-[0.2em] text-zinc-500">Фотогалерея с мероприятий</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {portfolioList.map((img: string, idx: number) => (
                  <div
                    key={`${img}-${idx}`}
                    className="rounded-2xl overflow-hidden border border-zinc-800 aspect-[4/5] bg-zinc-950"
                  >
                    <OptimizedPhoto width={640} height={800} sizes="(max-width: 640px) 50vw, 320px"
                      src={img}
                      loading="lazy" decoding="async"
                      alt={`Portfolio ${idx + 1}`}
                      className="w-full h-full object-contain"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Отзывы */}
          <div className="border-t border-zinc-800/80 pt-8 space-y-4">
            <h2 className="text-xs uppercase tracking-[0.2em] text-zinc-500">
              Отзывы клиентов ({reviews.length})
              {verifiedCount > 0 && (
                <span className="ml-2 normal-case tracking-normal text-emerald-400">· ✓ {verifiedCount} проверенных заказов</span>
              )}
            </h2>
            {reviews.length === 0 ? (
              <p className="text-xs text-zinc-500">Отзывов пока нет.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-zinc-950/70 border border-zinc-800/80 rounded-2xl p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-200">
                        {rev.author_name}
                        {rev.request_id && verified.has(rev.request_id) && (
                          <span
                            className="ml-2 px-2 py-0.5 rounded-full border border-emerald-500/40 text-[10px] text-emerald-300 font-normal"
                            title="Клиент подтвердил, что праздник состоялся"
                          >
                            ✓ Проверенный заказ
                          </span>
                        )}
                      </span>
                      <span className="text-amber-400 font-mono">
                        {'★'.repeat(rev.rating)}
                        <span className="text-zinc-600">{'★'.repeat(Math.max(0, 5 - rev.rating))}</span>
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="text-xs text-zinc-400 leading-relaxed">{rev.comment}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-zinc-800/80 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <span className="text-xs text-zinc-500 tracking-wider uppercase">
              🔒 Заявки и согласование условий через платформу AZUKITA
            </span>
            <button
              type="button"
              onClick={() => openOrderModal('')}
              className="w-full sm:w-auto px-8 py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-full transition shadow-lg shadow-amber-500/20"
            >
              Запросить дату / Написать
            </button>
          </div>
        </div>
      </div>

      {showAuthPrompt && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 md:p-8 max-w-md w-full space-y-6 shadow-2xl text-center">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAuthPrompt(false)}
                className="text-zinc-500 hover:text-zinc-300 text-sm"
              >
                ✕
              </button>
            </div>
            <h3 className="text-lg font-light text-amber-100">Войдите, чтобы оставить заявку</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Отправлять заявки специалистам могут только зарегистрированные пользователи.
              Регистрация занимает меньше минуты, после неё вы сможете общаться со специалистом
              и следить за заявкой в личном кабинете.
            </p>
            <Link
              href={`/auth?next=${encodeURIComponent(`/specialist/${id}`)}`}
              className="block w-full px-6 py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-full transition"
            >
              Войти или зарегистрироваться
            </Link>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 md:p-8 max-w-md w-full space-y-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-zinc-800 pb-4">
              <h3 className="text-lg font-light text-amber-100">Запрос специалисту</h3>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false)
                  setSuccess(false)
                }}
                className="text-zinc-500 hover:text-zinc-300 text-sm"
              >
                ✕
              </button>
            </div>

            {success ? (
              <div className="text-center py-8 space-y-4">
                <div className="text-emerald-400 text-lg font-medium">Заявка успешно отправлена!</div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Специалист получит запрос и сможет согласовать детали и стоимость в личном кабинете.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false)
                    setSuccess(false)
                  }}
                  className="px-6 py-2.5 bg-amber-500 text-zinc-950 text-xs font-bold uppercase tracking-widest rounded-full"
                >
                  Закрыть
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendRequest} className="space-y-4">
                {services.length > 0 && (
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-1">
                      Пакет / услуга
                    </label>
                    <select
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500"
                    >
                      <option value="">Индивидуальный запрос</option>
                      {services.map((srv) => (
                        <option key={srv.id} value={srv.id}>
                          {srv.title} {srv.price_label ? `— ${srv.price_label}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-1">
                    Ваше имя
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500"
                    placeholder="Иван"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-1">
                    Телефон / WhatsApp
                  </label>
                  <input
                    type="text"
                    required
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500"
                    placeholder="+34 ..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-1">
                      Дата мероприятия
                    </label>
                    <input
                      type="date"
                      required
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-1">
                      Город / локация
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500"
                      placeholder="Torrevieja / Benidorm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-1">
                    Ориентировочный бюджет
                  </label>
                  <input
                    type="text"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500"
                    placeholder="Например: 600 €"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-1">
                    Комментарий / Пожелания
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500"
                    placeholder="Где будет проходить событие, формат, тайминг..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-xl transition shadow-lg"
                >
                  {submitting ? 'Отправка...' : 'Отправить запрос'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
