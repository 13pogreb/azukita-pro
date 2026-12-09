'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import OptimizedPhoto from '@/components/OptimizedPhoto'
import StatusBadges from '@/components/StatusBadges'
import { isPro, isTop as isTopMember, whatsappLink, type Membership } from '@/lib/membership'

export interface AzukitaCardData {
  id: string
  full_name: string | null
  category: string | null
  price: string | null
  description: string | null
  avatar_url: string | null
}

const EVENT_TYPES = [
  'Свадьба',
  'День рождения / Юбилей',
  'Корпоратив',
  'Детский праздник',
  'Семейный ужин / Крестины',
  'Другое',
]

export default function TurnkeySection({
  azukitaProfile,
  azukitaMembership,
}: {
  azukitaProfile: AzukitaCardData | null
  azukitaMembership?: Membership | null
}) {
  const [modalOpen, setModalOpen] = useState(false)
  const [eventDate, setEventDate] = useState('')
  const [eventType, setEventType] = useState(EVENT_TYPES[0])
  const [city, setCity] = useState('')
  const [clientName, setClientName] = useState('')
  const [contact, setContact] = useState('')
  const [website, setWebsite] = useState('') // скрытое поле-ловушка для спам-ботов
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (!modalOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
    }
  }, [modalOpen])

  const openModal = () => {
    setError('')
    setSent(false)
    setModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await fetch('/api/turnkey-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_date: eventDate,
          event_type: eventType,
          city,
          client_name: clientName,
          contact,
          website,
        }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (!res.ok || !json?.ok) {
        setError(json?.error || 'Не удалось отправить заявку. Попробуйте ещё раз.')
        return
      }
      setSent(true)
      setEventDate('')
      setCity('')
      setClientName('')
      setContact('')
      setWebsite('')
    } catch {
      setError('Ошибка сети. Проверьте подключение и попробуйте снова.')
    } finally {
      setSubmitting(false)
    }
  }

  const waHref = whatsappLink(
    'Здравствуйте! Хочу обсудить организацию мероприятия под ключ с агентством AZUKITA.'
  )
  const isTop = isTopMember(azukitaMembership)
  const pro = isPro(azukitaMembership)

  return (
    <>
      <section id="turnkey" aria-labelledby="turnkey-heading" className="scroll-mt-24 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
          <div>
            <p className="text-[10px] uppercase tracking-[0.25em] text-amber-400">
              Два формата подготовки праздника
            </p>
            <h2 id="turnkey-heading" className="text-xl md:text-2xl font-light text-amber-100 mt-1">
              Как вы хотите организовать событие?
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Специалисты, которых мы отобрали сами · каждую анкету проверяем вручную
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Путь 1: Организация под ключ от агентства AZUKITA */}
          <article className="relative overflow-hidden rounded-3xl border border-amber-500/50 bg-gradient-to-br from-amber-500/12 via-zinc-900/80 to-zinc-950 p-6 md:p-8 flex flex-col justify-between gap-6 shadow-xl shadow-amber-500/5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-block text-[10px] uppercase tracking-[0.2em] px-3 py-1 rounded-full bg-amber-500 text-zinc-950 font-bold">
                  Под ключ · Агентство AZUKITA
                </span>
                <span className="text-xs text-amber-200/80">Коста-Бланка</span>
              </div>

              <div className="space-y-2">
                <h3 className="text-2xl font-light text-amber-100">Организуйте всё за меня</h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Агентство AZUKITA берёт праздник под ключ: концепция, смета, площадка, команда и координация. Мы подключаем специалистов, которых отобрали сами и проверили в реальных проектах.
                </p>
                <Link href="/organizatsiya-prazdnikov" className="inline-block text-xs text-amber-300 underline underline-offset-4 hover:text-amber-200">
                  Подробнее об организации под ключ →
                </Link>
              </div>

              {/* Закреплённая карточка агентства AZUKITA */}
              {azukitaProfile && (
                <Link
                  href={`/specialist/${azukitaProfile.id}`}
                  className="group block rounded-2xl border border-amber-400/40 bg-zinc-950/80 p-4 hover:border-amber-400 transition"
                >
                  <div className="flex items-center gap-3.5">
                    {azukitaProfile.avatar_url ? (
                      <OptimizedPhoto
                        width={112}
                        height={112}
                        sizes="56px"
                        src={azukitaProfile.avatar_url}
                        alt={azukitaProfile.full_name || 'AZUKITA'}
                        className="w-14 h-14 rounded-full object-cover border-2 border-amber-400 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-full bg-zinc-800 border-2 border-amber-400/70 flex items-center justify-center text-xs text-amber-200 shrink-0">
                        AZK
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-amber-100 group-hover:text-amber-300 transition truncate">
                          {azukitaProfile.full_name || 'AZUKITA'}
                        </span>
                        {isTop && (
                          <span className="text-[9px] uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-400 text-zinc-950 font-bold">
                            {pro ? '👑 AZUKITA PRO' : '⭐ ТОП'}
                          </span>
                        )}
                      </div>
                      <StatusBadges membership={azukitaMembership} />
                      <p className="text-xs text-zinc-400 line-clamp-2">
                        {azukitaProfile.description || 'Полная организация и кураторство мероприятий в Испании.'}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-amber-300 group-hover:translate-x-0.5 transition">
                      →
                    </span>
                  </div>
                </Link>
              )}

              {/* Переход на свадебный лендинг агентства */}
              <Link
                href="/wedding"
                className="group flex items-center justify-between gap-3 rounded-2xl border border-[#c9a875]/40 bg-[#0c0c0d] px-4 py-3 hover:border-[#c9a875] transition"
              >
                <span className="min-w-0">
                  <span className="block text-[10px] uppercase tracking-[0.32em] text-[#c9a875]">AZUKITA Wedding</span>
                  <span className="block text-sm text-[#f3ece1] font-[Georgia,'Times_New_Roman',serif] mt-0.5">
                    Свадьба вашей мечты в Испании
                  </span>
                </span>
                <span className="shrink-0 text-xs text-[#c9a875] group-hover:translate-x-0.5 transition">→</span>
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={openModal}
                className="flex-1 px-6 py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-full transition shadow-lg shadow-amber-500/20 text-center"
              >
                Оставить заявку
              </button>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 px-6 py-3.5 bg-zinc-900 hover:bg-zinc-800 border border-emerald-500/40 hover:border-emerald-400 text-emerald-300 font-semibold text-xs uppercase tracking-wider rounded-full transition text-center"
              >
                Написать в WhatsApp
              </a>
            </div>
          </article>

          {/* Путь 2: Самостоятельный подбор команды */}
          <article className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 md:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-block text-[10px] uppercase tracking-[0.2em] px-3 py-1 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700 font-medium">
                  Самостоятельный подбор
                </span>
                <span className="text-xs text-zinc-500">Прямая связь · 0 € за поиск</span>
              </div>

              <div className="space-y-2">
                <h3 className="text-2xl font-light text-zinc-100">Соберу команду сам</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Выбирайте ведущих, DJ, фотографов, видеографов, декораторов и артистов напрямую. В витрине — специалисты, которых мы отобрали сами, а каждую анкету проверяем вручную.
                </p>
              </div>

              <ul className="space-y-2 text-xs text-zinc-400 pt-1">
                <li className="flex items-start gap-2">
                  <span className="text-amber-400">✓</span>
                  <span>Прямые заявки, реальные отзывы и прозрачные пакеты услуг</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400">✓</span>
                  <span>Быстрый тендер: свободные специалисты сами предложат цены под ваш бюджет</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400">✓</span>
                  <span>Кэшбэк баллами за заказ: 1 балл = 1 € скидки у того же специалиста</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400">✓</span>
                  <span>
                    Бесплатный{' '}
                    <Link href="/planner" className="text-amber-300 hover:underline">
                      планер праздника
                    </Link>
                    : план подготовки, бюджет и команда в одном месте
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="flex-1 px-6 py-3.5 bg-zinc-100 hover:bg-white text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-full transition text-center"
              >
                Выбрать специалистов
              </button>
              <Link
                href="/tenders"
                className="flex-1 px-6 py-3.5 bg-zinc-950 hover:bg-zinc-900 border border-amber-500/40 hover:border-amber-400 text-amber-200 font-semibold text-xs uppercase tracking-wider rounded-full transition text-center"
              >
                ⚡ Быстрый тендер
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* Модальная форма заявки «Под ключ» */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="turnkey-modal-title"
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-zinc-800 bg-zinc-950 p-5 sm:p-7 space-y-5 max-h-[92dvh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-4">
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-amber-400">
                  Агентство AZUKITA · Под ключ
                </div>
                <h3 id="turnkey-modal-title" className="text-xl font-light text-amber-100 mt-1">
                  Заявка на организацию праздника
                </h3>
              </div>
              <button
                type="button"
                aria-label="Закрыть окно"
                onClick={() => setModalOpen(false)}
                className="w-9 h-9 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-100 flex items-center justify-center shrink-0"
              >
                ✕
              </button>
            </div>

            {sent ? (
              <div className="space-y-4 py-3 text-center">
                <div className="text-3xl">🎉</div>
                <div className="text-lg font-light text-amber-100">Заявка отправлена!</div>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  Мы сохранили ваше обращение и свяжемся с вами в ближайшее время, чтобы обсудить концепцию, бюджет и команду.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="flex-1 px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-full transition"
                  >
                    Закрыть
                  </button>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-6 py-3 border border-emerald-500/40 text-emerald-300 font-semibold text-xs uppercase tracking-wider rounded-full transition"
                  >
                    Написать в WhatsApp
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Скрытое поле-ловушка от спама */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="turnkey-website">Ваш сайт</label>
                  <input
                    id="turnkey-website"
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1.5 text-xs text-zinc-400">
                    <span>Дата праздника</span>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-zinc-100 [color-scheme:dark] focus:outline-none focus:border-amber-500"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs text-zinc-400">
                    <span>Тип праздника *</span>
                    <select
                      required
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
                    >
                      {EVENT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1.5 text-xs text-zinc-400">
                  <span>Город или регион в Испании *</span>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="Например: Аликанте, Барселона, Мадрид, Марбелья"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1.5 text-xs text-zinc-400">
                    <span>Ваше имя *</span>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Как к вам обращаться"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
                    />
                  </label>

                  <label className="block space-y-1.5 text-xs text-zinc-400">
                    <span>Телефон или WhatsApp *</span>
                    <input
                      type="tel"
                      required
                      maxLength={120}
                      placeholder="+34 ..."
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-zinc-100 focus:outline-none focus:border-amber-500"
                    />
                  </label>
                </div>

                {error && (
                  <p role="alert" className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5">
                    {error}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 px-6 py-3.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-full transition"
                  >
                    {submitting ? 'Отправка…' : 'Отправить заявку'}
                  </button>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-3.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-emerald-300 text-xs uppercase tracking-wider rounded-full text-center transition"
                  >
                    WhatsApp
                  </a>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
