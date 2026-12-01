'use client'

import { createBrowserClient } from '@supabase/ssr'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import PromoScroll from '@/components/PromoScroll'
import Footer from '@/components/Footer'

const CATEGORIES = [
  'Все',
  'Ведущий',
  'DJ',
  'Фотограф',
  'Видеограф',
  'Организатор',
  'Декоратор',
  'Артист',
]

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
      const matchesCategory = activeCategory === 'Все' || spec.category === activeCategory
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

  const resetFilters = () => {
    setSearchQuery('')
    setActiveCategory('Все')
    setOnlyVerified(false)
    setBudgetFilter('all')
    setSortBy('default')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center text-muted uppercase tracking-[0.25em] text-xs">
        Загрузка платформы AZUKITA...
      </div>
    )
  }

  const selectClass =
    'bg-white border border-line rounded-full px-4 py-2.5 text-sm text-ink focus:outline-none focus:border-plum focus:ring-2 focus:ring-plum/15 transition'

  return (
    <main className="min-h-screen bg-white text-ink flex flex-col justify-between">
      {/* Шапка сайта */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-xl border-b border-line/70">
        <div className="max-w-6xl mx-auto w-full px-6 md:px-10 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="font-display text-xl font-semibold tracking-tight text-ink">
            AZUKITA <span className="text-plum">PRO</span>
          </Link>
          <Link
            href="/dashboard"
            className="px-5 py-2 bg-ink hover:bg-plum text-white rounded-full text-sm font-medium transition"
          >
            Личный кабинет
          </Link>
        </div>
      </header>

      <div className="px-6 md:px-10 max-w-6xl mx-auto w-full space-y-16 md:space-y-20 pt-12 md:pt-20 pb-8">
        {/* Главный экран */}
        <section className="max-w-3xl">
          <p className="text-xs uppercase tracking-[0.25em] text-plum font-semibold">
            Costa Blanca Events by МОЇ ЛЮДИ
          </p>
          <h1 className="font-display text-[2.1rem] sm:text-5xl md:text-6xl font-semibold leading-[1.05] tracking-tight mt-5 text-balance">
            Ивент-специалисты и артисты для вашего праздника
          </h1>
          <p className="text-lg text-muted mt-6 max-w-2xl leading-relaxed">
            Ведущие, DJ, фотографы, видеографы, организаторы и декораторы на Costa Blanca. Выберите своих людей и
            отправьте заявку онлайн.
          </p>
        </section>

        {/* Блок партнерских акций */}
        <PromoScroll />

        {/* Поиск и фильтры */}
        <section className="bg-mist p-5 md:p-8 rounded-[28px] space-y-6">
          <div className="w-full max-w-3xl mx-auto relative">
            <input
              type="text"
              placeholder="Поиск по имени, категории или услуге..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-line rounded-full px-6 py-4 text-base text-ink placeholder:text-muted/70 focus:outline-none focus:border-plum focus:ring-4 focus:ring-plum/10 transition shadow-soft"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Очистить поиск"
                className="absolute right-6 top-1/2 -translate-y-1/2 text-muted hover:text-ink text-sm"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-2.5 w-full">
            {CATEGORIES.map((category) => (
              <button
                type="button"
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`px-5 py-2.5 text-sm rounded-full border transition duration-200 ${
                  activeCategory === category
                    ? 'bg-ink text-white border-ink font-medium'
                    : 'bg-white text-ink/80 border-line hover:border-ink/40'
                }`}
              >
                {category}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setOnlyVerified((prev) => !prev)}
              className={`px-5 py-2.5 text-sm rounded-full border transition duration-200 ${
                onlyVerified
                  ? 'bg-plum text-white border-plum font-medium'
                  : 'bg-white text-plum border-plum/30 hover:border-plum'
              }`}
            >
              ✓ Только проверенные
            </button>
          </div>

          {/* Бюджет и сортировка */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-5 border-t border-line">
            <select
              value={budgetFilter}
              onChange={(e) => setBudgetFilter(e.target.value as BudgetFilter)}
              aria-label="Фильтр по бюджету"
              className={selectClass}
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
              className={selectClass}
            >
              <option value="default">Сортировка: ТОП и новые</option>
              <option value="price_asc">Цена: по возрастанию</option>
              <option value="price_desc">Цена: по убыванию</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2.5 text-sm text-muted hover:text-plum rounded-full transition underline-offset-4 hover:underline"
              >
                Сбросить всё
              </button>
            )}
          </div>
        </section>

        {/* Каталог специалистов */}
        <section className="space-y-8">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">Каталог специалистов</h2>
            <span className="text-sm text-muted whitespace-nowrap tabular-nums">
              Найдено: {filteredSpecialists.length}
            </span>
          </div>

          {filteredSpecialists.length === 0 ? (
            <div className="text-center py-20 bg-mist rounded-[28px] space-y-3">
              <p className="font-display text-2xl">Ничего не найдено</p>
              <p className="text-sm text-muted">Попробуйте изменить параметры фильтра или очистить поиск.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 px-6 py-2.5 bg-ink hover:bg-plum text-white text-sm rounded-full transition"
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
                    className={`bg-white rounded-3xl p-6 transition duration-300 flex flex-col justify-between gap-6 relative overflow-hidden hover:-translate-y-1 ${
                      isTop ? 'shadow-soft-lg ring-1 ring-plum/25' : 'shadow-soft hover:shadow-soft-lg'
                    }`}
                  >
                    {isTop && (
                      <div className="absolute top-4 right-4 bg-plum text-white font-semibold text-[10px] uppercase tracking-[0.15em] px-3 py-1 rounded-full z-10">
                        ★ ТОП
                      </div>
                    )}

                    <div className="space-y-4">
                      <div className="flex items-start gap-4">
                        {spec.avatar_url ? (
                          <img
                            src={spec.avatar_url}
                            alt={spec.full_name || 'Специалист'}
                            className={`w-16 h-16 rounded-2xl object-cover shrink-0 ${
                              isTop ? 'ring-2 ring-plum/40 ring-offset-2' : ''
                            }`}
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-2xl bg-plum-soft flex items-center justify-center text-[10px] text-plum shrink-0">
                            Нет фото
                          </div>
                        )}

                        <div className={`flex flex-col items-start min-w-0 flex-1 ${isTop ? 'pr-14' : ''}`}>
                          <span className="text-[11px] uppercase tracking-[0.18em] text-plum font-semibold mb-1">
                            {spec.category || 'Специалист'}
                          </span>

                          <h3 className="font-display text-xl font-semibold text-ink leading-tight break-words w-full">
                            {spec.full_name}
                          </h3>

                          {isVerified && (
                            <span
                              className="mt-2 bg-plum-soft text-plum text-[11px] font-medium px-2.5 py-0.5 rounded-md inline-flex items-center gap-1 whitespace-nowrap"
                              title="Проверенный специалист"
                            >
                              ✓ Проверен
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-sm text-muted line-clamp-3 leading-relaxed">
                        {spec.description || 'Описание программы и услуг пока не добавлено.'}
                      </p>
                    </div>

                    <div className="border-t border-line pt-4 flex items-center justify-between gap-2">
                      <span className="text-base font-semibold text-ink truncate tabular-nums">
                        {spec.price || 'Цена по запросу'}
                      </span>

                      <Link
                        href={`/specialist/${spec.id}`}
                        className={`px-5 py-2.5 text-sm rounded-full transition font-medium shrink-0 whitespace-nowrap ${
                          isTop
                            ? 'bg-plum hover:bg-plum-dark text-white'
                            : 'bg-ink hover:bg-plum text-white'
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
        </section>
      </div>

      <Footer />
    </main>
  )
}
