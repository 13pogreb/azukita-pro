'use client'

import { createBrowserClient } from '@supabase/ssr'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { PROVINCES, type Geography } from '@/lib/geography'
import PromoScroll from '@/components/PromoScroll'
import Footer from '@/components/Footer'
import WeddingVideo from '@/components/WeddingVideo'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { COURSES_LABEL, canSeeProKonkurs } from '@/components/nav/links'
import { SPECIALIST_CATEGORIES, parseCategories } from '@/lib/categories'
import { CashbackBadge, CashbackBanner } from '@/components/Loyalty'
import StatusBadges from '@/components/StatusBadges'
import { fetchMemberships, isPro, isTop as isTopMember, sortByStatus, type MembershipMap } from '@/lib/membership'

// «Рекомендуем» пока скрыт (решение Анны). Чтобы вернуть блок внизу главной — поставить true.
const SHOW_RECOMMENDED = false

const CATEGORIES = ['Все', ...SPECIALIST_CATEGORIES.map((c) => c.value)]

type BudgetFilter = 'all' | 'up_to_300' | '300_to_800' | 'over_800'
type SortOption = 'default' | 'price_asc' | 'price_desc'

export interface SpecialistCard extends Geography {
  id: string
  full_name: string | null
  category: string | null
  price: string | null
  description: string | null
  avatar_url: string | null
  is_top: boolean | null
  is_verified: boolean | null
  is_active: boolean | null
}

function parseNumericPrice(priceStr: string | null): number | null {
  if (!priceStr) return null
  const normalized = priceStr.replace(',', '.')
  const match = normalized.match(/\d+(?:\.\d+)?/)
  if (!match) return null
  const value = Number(match[0])
  return Number.isFinite(value) ? value : null
}

// initialSpecialists приходит с сервера, чтобы каталог был виден Google.
// Если сервер не смог загрузить список (null), загружаем его в браузере, как раньше.
export default function HomeClient({
  initialSpecialists,
  initialMemberships = {},
}: {
  initialSpecialists: SpecialistCard[] | null
  initialMemberships?: MembershipMap
}) {
  const [specialists, setSpecialists] = useState<SpecialistCard[]>(initialSpecialists ?? [])
  // Кнопки разделов: ProKonkurs показываем только специалистам и администратору
  const { user: currentUser } = useCurrentUser()
  const sectionButtons = [
    { href: '#catalog', label: '👥 Каталог' },
    { href: '/tenders', label: '⚡ Тендеры' },
    ...(canSeeProKonkurs(currentUser) ? [{ href: '/prokonkurs', label: '🎲 ProKonkurs' }] : []),
    { href: '/courses', label: `🎓 ${COURSES_LABEL}` },
  ]
  const [loading, setLoading] = useState(!initialSpecialists)

  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('Все')

  // Ссылка из планера праздника: /?category=Фотограф#catalog
  useEffect(() => {
    const cat = new URLSearchParams(window.location.search).get('category')
    if (!cat || !CATEGORIES.includes(cat)) return
    const id = requestAnimationFrame(() => {
      setActiveCategory(cat)
      document.getElementById('catalog')?.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(id)
  }, [])
  const [onlyTop, setOnlyTop] = useState(false)
  // Статусы Топ и PRO (таблица memberships). Пусто, если SQL ещё не запущен.
  // Применяем только после загрузки страницы в браузере: статус Топ/PRO зависит от текущей даты,
  // а при сборке сайта (prerender) Next.js запрещает читать время в клиентских компонентах.
  const [memberships, setMemberships] = useState<MembershipMap>({})
  // «Рекомендуем»: случайные Топ и PRO, каждый раз в новом порядке
  const [recommendedIds, setRecommendedIds] = useState<string[]>([])
  const [onlyCashback, setOnlyCashback] = useState(false)
  // Кэшбэк (программа лояльности): id специалиста → процент. Пусто, если SQL ещё не запущен.
  const [cashback, setCashback] = useState<Record<string, number>>({})
  const [provinceFilter,setProvinceFilter]=useState('')
  const [cityFilter,setCityFilter]=useState('')
  const [budgetFilter, setBudgetFilter] = useState<BudgetFilter>('all')
  const [sortBy, setSortBy] = useState<SortOption>('default')

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  useEffect(() => {
    supabase
      .from('loyalty_programs')
      .select('specialist_id, percent')
      .eq('enabled', true)
      .then(({ data }) => {
        const map: Record<string, number> = {}
        ;(data || []).forEach((p: { specialist_id: string; percent: number }) => {
          map[p.specialist_id] = p.percent
        })
        setCashback(map)
      })
  }, [])

  useEffect(() => {
    let cancelled = false
    const id = requestAnimationFrame(() => {
      if (!cancelled && Object.keys(initialMemberships).length > 0) setMemberships(initialMemberships)
    })
    fetchMemberships(supabase).then((m) => {
      if (!cancelled && Object.keys(m).length > 0) setMemberships(m)
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(id)
    }
  }, [])

  useEffect(() => {
    const ids = specialists.filter((s) => isTopMember(memberships[s.id])).map((s) => s.id)
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    const id = requestAnimationFrame(() => setRecommendedIds(ids.slice(0, 3)))
    return () => cancelAnimationFrame(id)
  }, [specialists, memberships])

  useEffect(() => {
    if (initialSpecialists) return

    const fetchData = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, category, price, description, avatar_url, is_top, is_verified, is_active, work_country, work_province, work_cities, nationwide')
        .eq('is_active', true)
        .eq('role', 'specialist')
        .eq('moderation_status', 'approved')
        .order('created_at', { ascending: false })

      if (!error && data) {
        const validProfiles = data.filter(
          (p) => p.full_name && p.full_name.trim() !== '' && p.full_name !== 'Без имени'
        )
        setSpecialists(validProfiles)
      }
      setLoading(false)
    }

    fetchData()
  }, [])

  const recommended = recommendedIds
    .map((id) => specialists.find((s) => s.id === id))
    .filter((s): s is SpecialistCard => Boolean(s))

  const filteredSpecialists = sortByStatus(specialists, memberships)
    .filter((spec) => {
      const matchesCategory = activeCategory === 'Все' || parseCategories(spec.category).includes(activeCategory)
      const matchesSearch =
        !searchQuery.trim() ||
        spec.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        spec.category?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        spec.description?.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesTop = !onlyTop || isTopMember(memberships[spec.id])
      const matchesCashback = !onlyCashback || cashback[spec.id] != null

      const numericPrice = parseNumericPrice(spec.price)
      let matchesBudget = true
      if (budgetFilter !== 'all') {
        if (numericPrice === null) {
          matchesBudget = false
        } else if (budgetFilter === 'up_to_300') {
          matchesBudget = numericPrice <= 300
        } else if (budgetFilter === '300_to_800') {
          matchesBudget = numericPrice > 300 && numericPrice <= 800
        } else if (budgetFilter === 'over_800') {
          matchesBudget = numericPrice > 800
        }
      }

      return matchesCategory && matchesSearch && matchesTop && matchesCashback && matchesBudget && (!provinceFilter || spec.nationwide || spec.work_province===provinceFilter) && (!cityFilter.trim() || spec.nationwide || (spec.work_cities||[]).some(c=>c.toLowerCase().includes(cityFilter.trim().toLowerCase())))
    })
    .sort((a, b) => {
      if (sortBy === 'default') return 0
      const priceA = parseNumericPrice(a.price)
      const priceB = parseNumericPrice(b.price)
      if (priceA === null && priceB === null) return 0
      if (priceA === null) return 1
      if (priceB === null) return -1
      return sortBy === 'price_asc' ? priceA - priceB : priceB - priceA
    })

  const hasActiveFilters =
    !!provinceFilter || !!cityFilter.trim() ||
    searchQuery.trim() !== '' ||
    activeCategory !== 'Все' ||
    onlyTop ||
    onlyCashback ||
    budgetFilter !== 'all' ||
    sortBy !== 'default'

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка платформы AZUKITA...
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="p-6 md:p-16 space-y-12 max-w-6xl mx-auto w-full">
        {/* Шапка сайта: название и «by МОЇ ЛЮДИ» сверху, под ними кнопки разделов */}
        <div className="relative overflow-hidden rounded-3xl border border-zinc-800 min-h-[420px] md:min-h-[480px] px-5 py-6 md:px-12 md:py-10 flex flex-col justify-between gap-10">
          <WeddingVideo />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/55 to-black/35" />
          <div className="relative flex items-start justify-between gap-4">
            <div>
              <h1 className="text-[26px] sm:text-4xl md:text-5xl font-light tracking-wide text-amber-100 leading-none whitespace-nowrap">AZUKITA PRO</h1>
              <p className="text-[10px] md:text-xs text-zinc-300/80 uppercase tracking-widest mt-2">
                Ивент-специалисты и артисты
              </p>
            </div>
            <span className="shrink-0 pt-1.5 md:pt-2 text-[9px] sm:text-[10px] md:text-xs uppercase tracking-[0.15em] sm:tracking-[0.3em] text-amber-200/80 text-right whitespace-nowrap">
              by МОЇ ЛЮДИ
            </span>
          </div>
          <nav aria-label="Разделы сайта" className="relative grid grid-cols-2 md:flex md:flex-wrap md:justify-center gap-2.5 md:gap-3">
            {sectionButtons.map((b, i) => (
              <Link
                key={b.href}
                href={b.href}
                className={`${i === sectionButtons.length - 1 && sectionButtons.length % 2 ? 'col-span-2 ' : ''}flex items-center justify-center text-center px-3 md:px-7 py-3.5 md:py-3 bg-zinc-950/80 backdrop-blur-sm border border-amber-500/40 hover:border-amber-400 hover:bg-zinc-900 rounded-full text-[11px] md:text-xs uppercase tracking-wider text-amber-100 font-bold transition shadow-lg`}
              >
                {b.label}
              </Link>
            ))}
            <div className="col-span-2 grid grid-cols-2 gap-2.5 md:flex md:gap-3">
              <Link
                href="/planner"
                className="planner-glow relative flex items-center justify-center text-center px-3 md:px-7 py-3.5 md:py-3 rounded-full text-[11px] md:text-xs uppercase tracking-wider text-white font-bold bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-400 hover:brightness-110 transition"
              >
                🎉 Планер праздника
                <span className="absolute -top-2 -right-1 md:-right-2 px-2 py-0.5 rounded-full bg-emerald-400 text-zinc-950 text-[9px] font-bold tracking-wider shadow">
                  бесплатно
                </span>
              </Link>
              <Link
                href="/dashboard"
                className="flex items-center justify-center text-center px-3 md:px-7 py-3.5 md:py-3 bg-amber-500 hover:bg-amber-400 rounded-full text-[11px] md:text-xs uppercase tracking-wider text-zinc-950 font-bold transition shadow-lg shadow-amber-500/20"
              >
                Личный кабинет
              </Link>
            </div>
          </nav>
        </div>

        {/* Кэшбэк у специалистов */}
        {Object.keys(cashback).length > 0 && (
          <CashbackBanner
            maxPercent={Math.max(...Object.values(cashback))}
            onShowCashback={() => {
              setOnlyCashback(true)
              document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
          />
        )}

        {/* Блок партнерских акций */}
        <PromoScroll />

        {/* Быстрый тендер */}
        <Link
          href="/tenders"
          className="group flex flex-col md:flex-row items-center justify-between gap-5 rounded-3xl border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-zinc-900/60 to-zinc-900/40 px-6 py-6 md:px-10 hover:border-amber-500/50 transition"
        >
          <div className="text-center md:text-left">
            <div className="text-lg font-light text-amber-100">⚡ Не хотите искать сами? Запустите быстрый тендер</div>
            <p className="text-sm text-zinc-400 mt-1">
              Укажите дату, город и бюджет — свободные специалисты пришлют свои предложения, а вы выберете лучшее.
            </p>
          </div>
          <span className="shrink-0 px-6 py-3 bg-amber-500 group-hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition">
            Запустить тендер
          </span>
        </Link>

        {/* Поиск и фильтры */}
        <div className="bg-zinc-900/40 p-6 md:p-8 rounded-3xl border border-zinc-800/80 space-y-6">
          <div className="w-full max-w-3xl mx-auto relative">
            <input
              type="text"
              placeholder="Поиск по имени, категории или услуге..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-full px-6 py-4 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50 transition shadow-inner"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-zinc-500 hover:text-zinc-300 text-sm"
                aria-label="Очистить поиск"
              >
                ✕
              </button>
            )}
          </div>

          <div className="-mx-6 px-6 md:mx-0 md:px-0 flex flex-nowrap md:flex-wrap md:justify-center gap-2 md:gap-3 overflow-x-auto no-scrollbar snap-x scroll-px-6 md:scroll-px-0 py-1 w-auto md:w-full">
            {CATEGORIES.map((category) => (
              <button
                type="button"
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`shrink-0 snap-start px-5 py-3 md:py-2.5 text-[10px] uppercase tracking-widest rounded-full border transition duration-300 ${
                  activeCategory === category
                    ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500 shadow-md shadow-amber-500/20'
                    : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-amber-500/50 hover:text-amber-100'
                }`}
              >
                {category}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setOnlyTop((prev) => !prev)}
              className={`shrink-0 snap-start px-5 py-3 md:py-2.5 text-[10px] uppercase tracking-widest rounded-full border transition duration-300 ${
                onlyTop
                  ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500 shadow-md shadow-amber-500/20'
                  : 'bg-zinc-950 text-amber-300 border-amber-500/40 hover:border-amber-500 hover:text-amber-200'
              }`}
            >
              ⭐ Топ и PRO
            </button>

            {Object.keys(cashback).length > 0 && (
              <button
                type="button"
                onClick={() => setOnlyCashback((prev) => !prev)}
                className={`shrink-0 snap-start px-5 py-3 md:py-2.5 text-[10px] uppercase tracking-widest rounded-full border transition duration-300 ${
                  onlyCashback
                    ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500 shadow-md shadow-amber-500/20'
                    : 'bg-zinc-950 text-amber-300 border-amber-500/40 hover:border-amber-500 hover:text-amber-200'
                }`}
              >
                💰 С кэшбэком
              </button>
            )}
          </div>

          {/* Бюджет и сортировка */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-zinc-800/60">
            <select aria-label="Провинция" value={provinceFilter} onChange={e=>setProvinceFilter(e.target.value)} className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-xs"><option value="">Все провинции</option>{PROVINCES.map(p=><option key={p}>{p}</option>)}</select>
            <input aria-label="Город" placeholder="Город" value={cityFilter} onChange={e=>setCityFilter(e.target.value)} className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-xs"/>
            <select
              value={budgetFilter}
              onChange={(e) => setBudgetFilter(e.target.value as BudgetFilter)}
              aria-label="Фильтр по бюджету"
              className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-xs text-zinc-300 focus:outline-none focus:border-amber-500/50"
            >
              <option value="all">Бюджет: любой</option>
              <option value="up_to_300">До 300 €</option>
              <option value="300_to_800">300 € – 800 €</option>
              <option value="over_800">От 800 €</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Сортировка"
              className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-xs text-zinc-300 focus:outline-none focus:border-amber-500/50"
            >
              <option value="default">Сортировка: PRO, Топ и новые</option>
              <option value="price_asc">Цена: по возрастанию</option>
              <option value="price_desc">Цена: по убыванию</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setActiveCategory('Все')
                  setOnlyTop(false)
                  setOnlyCashback(false)
                  setBudgetFilter('all'); setProvinceFilter(''); setCityFilter('')
                  setSortBy('default')
                }}
                className="px-4 py-2 text-xs text-zinc-400 hover:text-amber-300 border border-zinc-800 rounded-full transition"
              >
                Сбросить всё
              </button>
            )}
          </div>
        </div>

        {/* Каталог специалистов */}
        <div id="catalog" className="space-y-6 scroll-mt-6">
          <div className="flex items-center justify-between px-2">
            <h2 className="text-sm uppercase tracking-[0.2em] text-zinc-400 font-medium">
              Каталог специалистов
            </h2>
            <span className="text-xs text-zinc-500 uppercase tracking-widest">
              Найдено: {filteredSpecialists.length}
            </span>
          </div>

          {filteredSpecialists.length === 0 ? (
            <div className="text-center py-20 bg-zinc-900/40 border border-zinc-800 rounded-3xl space-y-3">
              <p className="text-zinc-400 text-sm uppercase tracking-wider">Ничего не найдено</p>
              <p className="text-xs text-zinc-600">
                Попробуйте изменить параметры фильтра или очистить поиск.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setActiveCategory('Все')
                  setOnlyTop(false)
                  setOnlyCashback(false)
                  setBudgetFilter('all'); setProvinceFilter(''); setCityFilter('')
                  setSortBy('default')
                }}
                className="mt-4 px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs uppercase tracking-widest rounded-full transition"
              >
                Сбросить фильтры
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredSpecialists.map((spec) => {
                const membership = memberships[spec.id]
                const isTop = isTopMember(membership)
                const pro = isPro(membership)

                return (
                  <div
                    key={spec.id}
                    className={`bg-zinc-900/60 border rounded-3xl p-6 backdrop-blur-sm transition duration-300 flex flex-col justify-between space-y-6 relative overflow-hidden ${
                      isTop
                        ? 'border-amber-500/80 shadow-xl shadow-amber-500/10 bg-gradient-to-b from-amber-500/5 via-zinc-900/60 to-zinc-900/60'
                        : 'border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    {isTop && (
                      <div
                        className={`absolute top-0 right-0 font-bold text-[10px] uppercase tracking-widest px-4 py-1.5 rounded-bl-2xl shadow-lg z-10 ${
                          pro
                            ? 'bg-gradient-to-l from-amber-300 via-yellow-200 to-amber-400 text-zinc-950'
                            : 'bg-gradient-to-l from-amber-500 to-amber-400 text-zinc-950'
                        }`}
                      >
                        {pro ? '👑 AZUKITA PRO' : '⭐ ТОП ПРОФИЛЬ'}
                      </div>
                    )}

                    <div className={`space-y-4 ${isTop ? 'pt-4' : ''}`}>
                      <div className="flex items-start gap-4">
                        {spec.avatar_url ? (
                          <img
                            src={spec.avatar_url}
                            alt={spec.full_name || 'Специалист'}
                            className={`w-16 h-16 rounded-full object-cover shadow-md shrink-0 ${
                              isTop ? 'border-2 border-amber-400' : 'border border-zinc-700'
                            }`}
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-full bg-zinc-800 flex items-center justify-center text-[10px] text-zinc-500 border border-zinc-700 shrink-0">
                            Нет фото
                          </div>
                        )}

                        <div className="flex flex-col items-start min-w-0 flex-1">
                          <span className="inline-block text-[9px] uppercase tracking-[0.2em] text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/20 mb-1.5">
                            {spec.category || 'Специалист'}
                          </span>

                          <h3 className="text-lg font-medium text-zinc-100 leading-tight break-words w-full">
                            {spec.full_name}
                          </h3>

                          <div className="mt-2">
                            <StatusBadges membership={membership} />
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-zinc-400 line-clamp-3 font-light leading-relaxed">
                        {spec.description || 'Описание программы и услуг пока не добавлено.'}
                      </p>
                    </div>

                    <div className="border-t border-zinc-800/80 pt-4 flex items-center justify-between gap-2">
                      <div className="flex flex-col items-start gap-1.5 min-w-0">
                        <span className="text-sm font-bold text-emerald-400 font-mono truncate max-w-full">
                          {spec.price || 'Цена по запросу'}
                        </span>
                        {cashback[spec.id] != null && <CashbackBadge percent={cashback[spec.id]} />}
                      </div>

                      <Link
                        href={`/specialist/${spec.id}`}
                        className={`px-5 py-2.5 text-xs uppercase tracking-widest rounded-full transition font-medium shadow-md shrink-0 whitespace-nowrap ${
                          isTop
                            ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold'
                            : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                        }`}
                      >
                        Подробнее →
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
        {/* Рекомендуем: Топ и PRO по очереди (внизу страницы, после каталога) */}
        {SHOW_RECOMMENDED && recommended.length > 0 && (
          <section aria-labelledby="recommended-title" className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <h2 id="recommended-title" className="text-sm uppercase tracking-[0.2em] text-amber-300 font-medium">
                ⭐ Рекомендуем
              </h2>
              <Link href="/pro" className="text-[10px] uppercase tracking-widest text-zinc-500 hover:text-amber-300 transition">
                Что такое AZUKITA PRO →
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {recommended.map((spec) => (
                <Link
                  key={spec.id}
                  href={`/specialist/${spec.id}`}
                  className="group flex items-center gap-4 rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-zinc-900/70 to-zinc-900/40 p-4 hover:border-amber-400/70 transition"
                >
                  {spec.avatar_url ? (
                    <img src={spec.avatar_url} alt={spec.full_name || 'Специалист'} className="w-14 h-14 rounded-full object-cover border-2 border-amber-400 shrink-0" />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-zinc-800 border-2 border-amber-400/60 shrink-0" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm text-zinc-100 font-medium truncate group-hover:text-amber-100">{spec.full_name}</div>
                    <div className="text-[10px] uppercase tracking-widest text-amber-400/80 truncate">{spec.category || 'Специалист'}</div>
                    <StatusBadges membership={memberships[spec.id]} verified={false} />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

      </div>

      <Footer />
    </main>
  )
}