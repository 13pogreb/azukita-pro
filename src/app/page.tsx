'use client'

import { createBrowserClient } from '@supabase/ssr'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import PromoScroll from '@/components/PromoScroll'
import Footer from '@/components/Footer'
import WeddingVideo from '@/components/WeddingVideo'
import { SPECIALIST_CATEGORIES, parseCategories } from '@/lib/categories'

const CATEGORIES = ['Все', ...SPECIALIST_CATEGORIES.map((c) => c.value)]

type BudgetFilter = 'all' | 'up_to_300' | '300_to_800' | 'over_800'
type SortOption = 'default' | 'price_asc' | 'price_desc'

interface SpecialistCard {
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

export default function Home() {
  // Временный выбор варианта видео для превью (?v=1|2|3)
  // Главная сначала показывает экран загрузки, поэтому чтение URL здесь не ломает гидратацию
  const [videoVariant, setVideoVariant] = useState(() => {
    if (typeof window === 'undefined') return 1
    const v = Number(new URLSearchParams(window.location.search).get('v'))
    return v >= 1 && v <= 3 ? v : 1
  })
  const showVariantSwitch = typeof window !== 'undefined'

  const [specialists, setSpecialists] = useState<SpecialistCard[]>([])
  const [loading, setLoading] = useState(true)

  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('Все')
  const [onlyVerified, setOnlyVerified] = useState(false)
  const [budgetFilter, setBudgetFilter] = useState<BudgetFilter>('all')
  const [sortBy, setSortBy] = useState<SortOption>('default')

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  useEffect(() => {
    const fetchData = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, category, price, description, avatar_url, is_top, is_verified, is_active')
        .eq('is_active', true)
        .eq('role', 'specialist')
        .eq('moderation_status', 'approved')
        .order('is_top', { ascending: false })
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

  const filteredSpecialists = specialists
    .filter((spec) => {
      const matchesCategory = activeCategory === 'Все' || parseCategories(spec.category).includes(activeCategory)
      const matchesSearch =
        !searchQuery.trim() ||
        spec.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        spec.category?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        spec.description?.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesVerified = !onlyVerified || spec.is_verified === true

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

      return matchesCategory && matchesSearch && matchesVerified && matchesBudget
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
    searchQuery.trim() !== '' ||
    activeCategory !== 'Все' ||
    onlyVerified ||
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
        {/* Шапка сайта */}
        <div
          className={
            videoVariant === 1
              ? 'relative overflow-hidden rounded-3xl border border-zinc-800 min-h-[420px] md:min-h-[480px] px-6 py-10 md:px-12 flex flex-col md:flex-row items-center md:items-end justify-between gap-6'
              : 'flex flex-col md:flex-row items-center justify-between border-b border-zinc-800 pb-8 gap-6'
          }
        >
          {videoVariant === 1 && (
            <>
              <WeddingVideo />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/55 to-black/35" />
            </>
          )}
          <div className="relative text-center md:text-left">
            <span className="text-[10px] uppercase tracking-[0.3em] text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20 font-medium">
              Costa Blanca Events by МОЇ ЛЮДИ
            </span>
            <h1 className="text-4xl md:text-5xl font-light tracking-wide text-amber-100 mt-3">AZUKITA PRO</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
              Ивент-специалисты и артисты
            </p>
          </div>
          <div className="relative flex flex-wrap justify-center items-center gap-3">
            <Link
              href="/prokonkurs"
              className="px-6 py-3 bg-amber-500 hover:bg-amber-400 rounded-full text-xs uppercase tracking-wider text-zinc-950 font-bold transition shadow-lg shadow-amber-500/20"
            >
              🎲 ProKonkurs
            </Link>
            <Link
              href="/dashboard"
              className="px-6 py-3 bg-zinc-900 border border-zinc-800 hover:border-amber-500/50 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition shadow-lg"
            >
              Личный кабинет
            </Link>
          </div>
        </div>

        {videoVariant === 2 && (
          <div className="relative overflow-hidden rounded-3xl border border-zinc-800 aspect-[4/5] sm:aspect-[16/9] md:aspect-[21/9]">
            <WeddingVideo />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 md:p-10">
              <p className="text-[10px] uppercase tracking-[0.3em] text-amber-400">Costa Blanca</p>
              <p className="text-2xl md:text-4xl font-light text-amber-50 mt-2">Свадьбы и праздники в Испании</p>
              <p className="text-xs md:text-sm text-zinc-300 mt-2 max-w-md">Фотографы, ведущие, декораторы и артисты в одном месте</p>
            </div>
          </div>
        )}

        {/* Блок партнерских акций */}
        <PromoScroll />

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
                className="absolute right-6 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 text-sm"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-3 w-full">
            {CATEGORIES.map((category) => (
              <button
                type="button"
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`px-5 py-2.5 text-[10px] uppercase tracking-widest rounded-full border transition duration-300 ${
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
              onClick={() => setOnlyVerified((prev) => !prev)}
              className={`px-5 py-2.5 text-[10px] uppercase tracking-widest rounded-full border transition duration-300 ${
                onlyVerified
                  ? 'bg-blue-500 text-white font-bold border-blue-500 shadow-md shadow-blue-500/20'
                  : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-blue-500/50 hover:text-blue-300'
              }`}
            >
              ✓ Только проверенные
            </button>
          </div>

          {/* Бюджет и сортировка */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-zinc-800/60">
            <select
              value={budgetFilter}
              onChange={(e) => setBudgetFilter(e.target.value as BudgetFilter)}
              aria-label="Фильтр по бюджету"
              className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2 text-xs text-zinc-300 focus:outline-none focus:border-amber-500/50"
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
              className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2 text-xs text-zinc-300 focus:outline-none focus:border-amber-500/50"
            >
              <option value="default">Сортировка: ТОП и новые</option>
              <option value="price_asc">Цена: по возрастанию</option>
              <option value="price_desc">Цена: по убыванию</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setActiveCategory('Все')
                  setOnlyVerified(false)
                  setBudgetFilter('all')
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
        <div className="space-y-6">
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
                  setOnlyVerified(false)
                  setBudgetFilter('all')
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
                const isTop = spec.is_top === true
                const isVerified = spec.is_verified === true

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
                      <div className="absolute top-0 right-0 bg-gradient-to-l from-amber-500 to-amber-400 text-zinc-950 font-bold text-[10px] uppercase tracking-widest px-4 py-1.5 rounded-bl-2xl shadow-lg z-10">
                        ⭐ ТОП ПРОФИЛЬ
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

                          {isVerified && (
                            <span
                              className="mt-2 bg-blue-500/20 text-blue-400 text-[10px] px-2.5 py-0.5 rounded-full border border-blue-500/30 inline-flex items-center gap-1 whitespace-nowrap shadow-sm"
                              title="Проверенный специалист"
                            >
                              ✓ Проверен
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-zinc-400 line-clamp-3 font-light leading-relaxed">
                        {spec.description || 'Описание программы и услуг пока не добавлено.'}
                      </p>
                    </div>

                    <div className="border-t border-zinc-800/80 pt-4 flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-emerald-400 font-mono truncate">
                        {spec.price || 'Цена по запросу'}
                      </span>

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
        {videoVariant === 3 && (
          <div className="relative overflow-hidden rounded-3xl border border-zinc-800 aspect-[4/5] sm:aspect-[16/9] md:aspect-[21/9]">
            <WeddingVideo />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 md:p-10">
              <p className="text-[10px] uppercase tracking-[0.3em] text-amber-400">Costa Blanca</p>
              <p className="text-2xl md:text-4xl font-light text-amber-50 mt-2">Свадьбы и праздники в Испании</p>
              <p className="text-xs md:text-sm text-zinc-300 mt-2 max-w-md">Фотографы, ведущие, декораторы и артисты в одном месте</p>
            </div>
          </div>
        )}
      </div>

      <Footer />

      {showVariantSwitch && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex gap-1 bg-zinc-900/95 border border-amber-500/40 rounded-full p-1 shadow-xl">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              onClick={() => {
                setVideoVariant(n)
                window.history.replaceState(null, '', `?v=${n}`)
              }}
              className={`px-4 py-2 rounded-full text-xs uppercase tracking-wider ${
                videoVariant === n ? 'bg-amber-500 text-zinc-950 font-bold' : 'text-zinc-300'
              }`}
            >
              Вариант {n}
            </button>
          ))}
        </div>
      )}
    </main>
  )
}