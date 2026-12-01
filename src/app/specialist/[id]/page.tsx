'use client'

import { createBrowserClient } from '@supabase/ssr'
import { Suspense, useEffect, useState, use } from 'react'
import Link from 'next/link'

interface SpecialistProfile {
  id: string
  full_name: string | null
  category: string | null
  price: string | null
  description: string | null
  avatar_url: string | null
  portfolio_images: string[] | null
  is_top: boolean | null
  is_verified: boolean | null
}

interface ServiceItem {
  id: string
  specialist_id: string
  title: string
  category: string
  city: string | null
  price_label: string | null
  description: string | null
  is_active: boolean
}

interface ReviewItem {
  id: string
  author_name: string
  rating: number
  comment: string | null
  created_at: string
}

function SpecialistDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const id = resolvedParams.id

  const [specialist, setSpecialist] = useState<SpecialistProfile | null>(null)
  const [services, setServices] = useState<ServiceItem[]>([])
  const [reviews, setReviews] = useState<ReviewItem[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [showAuthPrompt, setShowAuthPrompt] = useState(false)

  const [loading, setLoading] = useState(true)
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

  useEffect(() => {
    const fetchAll = async () => {
      try {
        setLoading(true)
        setError('')

        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          setCurrentUserId(user.id)
        }

        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', id)
          .single()

        if (profileError || !profileData) {
          setError('Специалист не найден')
          return
        }

        setSpecialist(profileData)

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
  }, [id])

  const openOrderModal = (serviceId = '') => {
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
      <div className="min-h-screen bg-white flex items-center justify-center text-muted uppercase tracking-[0.25em] text-xs">
        Загрузка профиля...
      </div>
    )
  }

  if (error || !specialist) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center text-ink space-y-4 p-6">
        <div className="text-red-600 text-sm">{error || 'Специалист не найден'}</div>
        <Link
          href="/"
          className="px-6 py-2.5 bg-ink text-white font-medium text-sm rounded-full"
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
    <main className="min-h-screen bg-mist text-ink px-6 py-10 md:p-16">
      <div className="max-w-4xl mx-auto space-y-10">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center text-sm text-muted hover:text-plum transition"
          >
            ← Назад к каталогу
          </Link>
          <Link
            href="/dashboard"
            className="text-sm text-muted hover:text-plum transition"
          >
            Личный кабинет →
          </Link>
        </div>

        <div className="bg-white rounded-[32px] p-6 sm:p-8 md:p-12 shadow-soft space-y-10">
          <div className="flex flex-col md:flex-row items-center md:items-start gap-8">
            {specialist.avatar_url ? (
              <img
                src={specialist.avatar_url}
                alt={specialist.full_name || 'Специалист'}
                className="w-32 h-32 md:w-40 md:h-40 rounded-[28px] object-cover shadow-soft-lg shrink-0"
              />
            ) : (
              <div className="w-32 h-32 md:w-40 md:h-40 rounded-[28px] bg-plum-soft flex items-center justify-center text-xs text-plum shrink-0">
                Нет фото
              </div>
            )}

            <div className="space-y-3 text-center md:text-left flex-1 min-w-0">
              <div className="flex flex-wrap justify-center md:justify-start items-center gap-2">
                <span className="inline-block text-xs uppercase tracking-[0.2em] text-plum font-semibold">
                  {specialist.category || 'Специалист'}
                </span>
                {averageRating && (
                  <span className="inline-block text-xs text-ink bg-mist px-3 py-1 rounded-full font-medium tabular-nums">
                    ★ {averageRating} ({reviews.length})
                  </span>
                )}
              </div>

              <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight text-ink break-words text-balance">
                {specialist.full_name || 'Имя не указано'}
              </h1>

              <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-1">
                {specialist.is_top && (
                  <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider bg-plum text-white rounded-full whitespace-nowrap">
                    ★ ТОП Специалист
                  </span>
                )}
                {specialist.is_verified && (
                  <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider bg-plum-soft text-plum rounded-full whitespace-nowrap">
                    ✓ Проверен Azukita
                  </span>
                )}
              </div>

              <p className="text-ink font-semibold text-xl pt-1 tabular-nums">
                {specialist.price || 'Цена по запросу'}
              </p>
            </div>
          </div>

          <div className="border-t border-line pt-8 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-ink">О программе и услугах</h2>
            <p className="text-ink/80 leading-relaxed whitespace-pre-wrap text-lg max-w-[65ch]">
              {specialist.description || 'Специалист еще не добавил подробное описание своих услуг.'}
            </p>
          </div>

          {/* Пакеты и объявления специалиста */}
          <div className="border-t border-line pt-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold text-ink">
                Пакеты и предложения
              </h2>
              <span className="text-sm text-muted tabular-nums">{services.length}</span>
            </div>

            {services.length === 0 ? (
              <p className="text-sm text-muted">
                Дополнительные пакеты услуг пока не добавлены — вы можете отправить индивидуальный запрос на нужную дату.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {services.map((srv) => (
                  <div
                    key={srv.id}
                    className="bg-mist rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-lg font-semibold text-ink">{srv.title}</h3>
                        <span className="text-sm font-semibold text-ink whitespace-nowrap tabular-nums">
                          {srv.price_label || 'По запросу'}
                        </span>
                      </div>
                      {srv.city && (
                        <p className="text-xs text-muted uppercase tracking-wider">
                          {srv.city}
                        </p>
                      )}
                      {srv.description && (
                        <p className="text-sm text-muted leading-relaxed whitespace-pre-line">
                          {srv.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openOrderModal(srv.id)}
                      className="w-full py-2.5 bg-white hover:bg-ink text-ink hover:text-white text-sm font-medium rounded-full transition"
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
            <div className="border-t border-line pt-8 space-y-4">
              <h2 className="font-display text-2xl font-semibold text-ink">Фотогалерея с мероприятий</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {portfolioList.map((img: string, idx: number) => (
                  <div
                    key={`${img}-${idx}`}
                    className="rounded-2xl overflow-hidden aspect-square bg-mist"
                  >
                    <img
                      src={img}
                      alt={`Portfolio ${idx + 1}`}
                      className="w-full h-full object-cover hover:scale-105 transition duration-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Отзывы */}
          <div className="border-t border-line pt-8 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Отзывы клиентов ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-muted">Отзывов пока нет.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-mist rounded-2xl p-5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">{rev.author_name}</span>
                      <span className="text-plum">
                        {'★'.repeat(rev.rating)}
                        <span className="text-line">{'★'.repeat(Math.max(0, 5 - rev.rating))}</span>
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="text-sm text-muted leading-relaxed">{rev.comment}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-line pt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <span className="text-sm text-muted">
              🔒 Заявки и согласование условий через платформу AZUKITA
            </span>
            <button
              type="button"
              onClick={() => openOrderModal('')}
              className="w-full sm:w-auto px-8 py-4 bg-plum hover:bg-plum-dark text-white font-medium text-base rounded-full transition shadow-soft"
            >
              Запросить дату / Написать
            </button>
          </div>
        </div>
      </div>

      {showAuthPrompt && (
        <div className="fixed inset-0 bg-ink/40 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[28px] p-8 max-w-md w-full space-y-6 shadow-2xl text-center">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAuthPrompt(false)}
                className="text-muted hover:text-ink text-sm"
              >
                ✕
              </button>
            </div>
            <h3 className="font-display text-2xl font-semibold text-ink">Войдите, чтобы оставить заявку</h3>
            <p className="text-sm text-muted leading-relaxed">
              Отправлять заявки специалистам могут только зарегистрированные пользователи.
              Регистрация занимает меньше минуты, после неё вы сможете общаться со специалистом
              и следить за заявкой в личном кабинете.
            </p>
            <Link
              href={`/auth?next=${encodeURIComponent(`/specialist/${id}`)}`}
              className="block w-full px-6 py-3.5 bg-plum hover:bg-plum-dark text-white font-medium text-base rounded-full transition"
            >
              Войти или зарегистрироваться
            </Link>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-ink/40 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[28px] p-8 max-w-md w-full space-y-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-line pb-4">
              <h3 className="font-display text-2xl font-semibold text-ink">Запрос специалисту</h3>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false)
                  setSuccess(false)
                }}
                className="text-muted hover:text-ink text-sm"
              >
                ✕
              </button>
            </div>

            {success ? (
              <div className="text-center py-8 space-y-4">
                <div className="text-plum font-display text-2xl font-semibold">Заявка успешно отправлена!</div>
                <p className="text-sm text-muted leading-relaxed">
                  Специалист получит запрос и сможет согласовать детали и стоимость в личном кабинете.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false)
                    setSuccess(false)
                  }}
                  className="px-6 py-2.5 bg-ink text-white text-sm font-medium rounded-full"
                >
                  Закрыть
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendRequest} className="space-y-4">
                {services.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1.5">
                      Пакет / услуга
                    </label>
                    <select
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                      className="w-full bg-white border border-line rounded-xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-plum focus:ring-2 focus:ring-plum/15"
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
                  <label className="block text-xs font-medium text-muted mb-1.5">
                    Ваше имя
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full bg-white border border-line rounded-xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-plum focus:ring-2 focus:ring-plum/15"
                    placeholder="Иван"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted mb-1.5">
                    Телефон / WhatsApp
                  </label>
                  <input
                    type="text"
                    required
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full bg-white border border-line rounded-xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-plum focus:ring-2 focus:ring-plum/15"
                    placeholder="+34 ..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1.5">
                      Дата мероприятия
                    </label>
                    <input
                      type="date"
                      required
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full bg-white border border-line rounded-xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-plum focus:ring-2 focus:ring-plum/15"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1.5">
                      Город / локация
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full bg-white border border-line rounded-xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-plum focus:ring-2 focus:ring-plum/15"
                      placeholder="Torrevieja / Benidorm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted mb-1.5">
                    Ориентировочный бюджет
                  </label>
                  <input
                    type="text"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full bg-white border border-line rounded-xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-plum focus:ring-2 focus:ring-plum/15"
                    placeholder="Например: 600 €"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted mb-1.5">
                    Комментарий / Пожелания
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full bg-white border border-line rounded-xl px-4 py-3 text-sm text-ink focus:outline-none focus:border-plum focus:ring-2 focus:ring-plum/15"
                    placeholder="Где будет проходить событие, формат, тайминг..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 bg-plum hover:bg-plum-dark text-white font-medium text-base rounded-full transition disabled:opacity-60"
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

export default function SpecialistPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center text-muted uppercase tracking-[0.25em] text-xs">
          Загрузка профиля...
        </div>
      }
    >
      <SpecialistDetailContent params={params} />
    </Suspense>
  )
}