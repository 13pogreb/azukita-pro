'use client'

import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import OptimizedPhoto from '@/components/OptimizedPhoto'
import { PROVINCES, type Geography } from '@/lib/geography'
import PromoScroll from '@/components/PromoScroll'
import Footer from '@/components/Footer'
import TurnkeySection from '@/components/TurnkeySection'
import WeddingVideo from '@/components/WeddingVideo'
import Icon from '@/components/ui/Icon'
import SpecialistTile from '@/components/catalog/SpecialistTile'
import { ALL_CATEGORY_SEO, SPECIALIST_CATEGORIES, CATEGORY_GROUPS, POPULAR_CATEGORIES, formatPublicCategories, getAzukitaProfileId, parseCategories, stripHiddenCategories } from '@/lib/categories'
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
  initialCashback = {},
  azukitaProfile: initialAzukitaProfile = null,
}: {
  initialSpecialists: SpecialistCard[] | null
  initialMemberships?: MembershipMap
  initialCashback?: Record<string, number>
  azukitaProfile?: SpecialistCard | null
}) {
  const [specialists, setSpecialists] = useState<SpecialistCard[]>(initialSpecialists ?? [])
  const [azukitaProfile, setAzukitaProfile] = useState<SpecialistCard | null>(initialAzukitaProfile)
  const [loading, setLoading] = useState(!initialSpecialists)

  // Показываем только категории, где есть специалисты. Появится первая анкета — категория вернётся сама.
  // Пока список не загрузился, показываем все.
  const filled = useMemo(() => {
    const all = SPECIALIST_CATEGORIES.map((c) => c.value)
    if (specialists.length === 0) return all
    const used = new Set(specialists.flatMap((s) => parseCategories(s.category)))
    return all.filter((v) => used.has(v))
  }, [specialists])
  const popular = useMemo(
    () => [...POPULAR_CATEGORIES.filter((v) => filled.includes(v)), ...filled.filter((v) => !POPULAR_CATEGORIES.includes(v))].slice(0, POPULAR_CATEGORIES.length),
    [filled]
  )

  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('Все')
  const [showCategories, setShowCategories] = useState(false)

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
  const [cashback, setCashback] = useState<Record<string, number>>(initialCashback)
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
    if (initialSpecialists && (azukitaProfile || !getAzukitaProfileId())) return

    const fetchData = async () => {
      if (!initialSpecialists) {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, full_name, category, price, description, avatar_url, is_top, is_verified, is_active, work_country, work_province, work_cities, nationwide')
          .eq('is_active', true)
          .eq('role', 'specialist')
          .eq('moderation_status', 'approved')
          .order('created_at', { ascending: false })

        if (!error && data) {
          const validProfiles = data
            .filter(
              (p) =>
                p.full_name &&
                p.full_name.trim() !== '' &&
                p.full_name !== 'Без имени' &&
                stripHiddenCategories(p.category).length > 0
            )
            .map((p) => ({
              ...p,
              category: formatPublicCategories(p.category) || p.category,
            }))
          setSpecialists(validProfiles)
        }
        setLoading(false)
      }

      const azukitaId = getAzukitaProfileId()
      if (!azukitaProfile && azukitaId) {
        const { data: own } = await supabase
          .from('profiles')
          .select('id, full_name, category, price, description, avatar_url, is_top, is_verified, is_active, work_country, work_province, work_cities, nationwide')
          .eq('id', azukitaId)
          .eq('is_active', true)
          .eq('role', 'specialist')
          .eq('moderation_status', 'approved')
          .maybeSingle()
        if (own) setAzukitaProfile(own as SpecialistCard)
      }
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
        spec.full_name?.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        spec.category?.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        spec.description?.toLowerCase().includes(searchQuery.trim().toLowerCase())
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

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="px-6 pt-3.5 pb-12 md:pt-7 space-y-8 max-w-6xl mx-auto w-full">
        {/* Главный экран: видео, заголовок и вход в кабинет. Разделы сайта — в меню слева и внизу */}
        <div className="relative overflow-hidden rounded-3xl min-h-[460px] p-[22px] md:min-h-[440px] md:p-6 flex flex-col justify-between gap-6">
          <WeddingVideo />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/25" />
          <span className="relative self-end text-[13px] text-[#fef3c6] whitespace-nowrap">by МОЇ ЛЮДИ</span>
          <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-5">
            <h1 className="max-w-[18em] text-[#fef3c6]">Ивент-агентство и специалисты на Коста-Бланке</h1>
            <Link href="/dashboard" className="az-btn is-pri self-end shrink-0">
              <Icon name="user" />
              Личный кабинет
            </Link>
          </div>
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

        {/* Два пути: «Организуйте всё за меня» и «Соберу команду сам» */}
        <TurnkeySection
          azukitaProfile={azukitaProfile}
          azukitaMembership={azukitaProfile ? memberships[azukitaProfile.id] : null}
        />

        {/* Поиск и фильтры */}
        <div id="catalog" className="scroll-mt-24 bg-zinc-900/40 p-4 md:p-6 rounded-3xl border border-zinc-800/80 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg text-amber-100 font-medium">Найти специалиста</h2>
            {hasActiveFilters && <button type="button" onClick={() => { setSearchQuery(''); setActiveCategory('Все'); setOnlyTop(false); setOnlyCashback(false); setBudgetFilter('all'); setProvinceFilter(''); setCityFilter(''); setSortBy('default') }} className="text-xs text-amber-300 hover:underline">Сбросить</button>}
          </div>
          <div className="relative">
            <svg aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
            <input type="search" aria-label="Поиск специалистов" placeholder="Имя, категория, описание..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-12 pr-12 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/60"/>
            {searchQuery && <button type="button" aria-label="Очистить поиск" onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 text-zinc-400"><Icon name="x" className="az-ii" /></button>}
          </div>
          <div className="space-y-3">
            <div className="text-xs text-zinc-400">Кого вы ищете?</div>
            <div className="flex flex-wrap gap-2">
              {['Все', ...popular, ...(activeCategory !== 'Все' && !popular.includes(activeCategory) ? [activeCategory] : [])].map(category => (
                <button key={category} type="button" aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)} className={`rounded-lg border px-3 py-2 text-xs transition ${activeCategory === category ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold' : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-amber-500/50'}`}>{category}</button>
              ))}
              {filled.length > popular.length && <button type="button" onClick={() => setShowCategories(v => !v)} aria-expanded={showCategories} aria-controls="catalog-categories" className="rounded-lg border border-amber-500/40 px-3 py-2 text-xs font-medium text-amber-300">{showCategories ? 'Свернуть категории ↑' : 'Все категории (' + filled.length + ') ↓'}</button>}
            </div>
            {showCategories && <div id="catalog-categories" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 border border-zinc-800 rounded-xl p-3">
              {CATEGORY_GROUPS.map(g => ({ label: g.label, values: g.values.filter(v => filled.includes(v)) })).filter(g => g.values.length > 0).map(group => <section key={group.label} className="space-y-2">
                <h3 className="text-xs font-semibold text-amber-200">{group.label}</h3>
                <div className="flex flex-wrap gap-1.5">{group.values.map(category => <button type="button" key={category} aria-pressed={activeCategory === category} onClick={() => { setActiveCategory(category); setShowCategories(false) }} className={`rounded-md px-2.5 py-2 text-xs border ${activeCategory === category ? 'bg-amber-500 text-zinc-950 border-amber-500' : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/50'}`}>{category}</button>)}</div>
              </section>)}
            </div>}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-zinc-800">
            <label className="min-w-0 text-xs text-zinc-400 space-y-1.5 block">Провинция<select value={provinceFilter} onChange={e=>setProvinceFilter(e.target.value)} className="block w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-3 text-xs text-zinc-200"><option value="">Все провинции</option>{PROVINCES.map(p=><option key={p}>{p}</option>)}</select></label>
            <label className="min-w-0 text-xs text-zinc-400 space-y-1.5 block">Город<input placeholder="Любой город" value={cityFilter} onChange={e=>setCityFilter(e.target.value)} className="block w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-3 text-xs text-zinc-200"/></label>
            <label className="min-w-0 text-xs text-zinc-400 space-y-1.5 block">Бюджет<select value={budgetFilter} onChange={e=>setBudgetFilter(e.target.value as BudgetFilter)} className="block w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-3 text-xs text-zinc-200"><option value="all">Любой бюджет</option><option value="up_to_300">До 300 €</option><option value="300_to_800">300–800 €</option><option value="over_800">Более 800 €</option></select></label>
            <label className="min-w-0 text-xs text-zinc-400 space-y-1.5 block">Сортировка<select value={sortBy} onChange={e=>setSortBy(e.target.value as SortOption)} className="block w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-3 text-xs text-zinc-200"><option value="default">Рекомендуемые</option><option value="price_asc">Сначала дешевле</option><option value="price_desc">Сначала дороже</option></select></label>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
            <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={onlyTop} onChange={e=>setOnlyTop(e.target.checked)} className="w-4 h-4 accent-amber-500"/> Топ и PRO</label>
            {Object.keys(cashback).length > 0 && <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={onlyCashback} onChange={e=>setOnlyCashback(e.target.checked)} className="w-4 h-4 accent-amber-500"/> С кэшбэком</label>}
          </div>
        </div>

        {/* Каталог специалистов */}
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2">
            <h2 className="text-lg text-amber-100">
              Каталог специалистов
            </h2>
            <span className="text-xs text-zinc-500 uppercase tracking-widest">
              Найдено: {filteredSpecialists.length}
            </span>
          </div>

          {loading && specialists.length === 0 ? (
            <div className="text-center py-20 bg-zinc-900/40 border border-zinc-800 rounded-3xl text-zinc-500 uppercase tracking-widest text-xs">
              Загрузка каталога специалистов...
            </div>
          ) : filteredSpecialists.length === 0 ? (
            <div className="az-card az-empty">
              <Icon name="search" />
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
            <div className="az-tiles">
              {filteredSpecialists.map((spec) => (
                <SpecialistTile
                  key={spec.id}
                  spec={spec}
                  category={spec.category || 'Специалист'}
                  isTop={isTopMember(memberships[spec.id])}
                  isPro={isPro(memberships[spec.id])}
                  cashback={cashback[spec.id]}
                />
              ))}
            </div>
          )}
        </div>
        {/* Рекомендуем: Топ и PRO по очереди (внизу страницы, после каталога) */}
        {SHOW_RECOMMENDED && recommended.length > 0 && (
          <section aria-labelledby="recommended-title" className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <h2 id="recommended-title" className="text-sm uppercase tracking-[0.2em] text-amber-300 font-medium">
                <Icon name="task" className="az-ii" /> Рекомендуем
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
                    <OptimizedPhoto width={128} height={128} sizes="64px" src={spec.avatar_url} loading="lazy" decoding="async" alt={spec.full_name || 'Специалист'} className="w-14 h-14 rounded-full object-cover border-2 border-amber-400 shrink-0" />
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

        {/* Категории специалистов: компактный блок. Все ссылки остаются в HTML (важно для поиска),
            лишние просто скрыты до нажатия «Все категории» */}
        <CategoriesBlock filled={filled} />

      </div>

      <Footer />
    </main>
  )
}
const CATEGORIES_VISIBLE = 10

function CategoriesBlock({ filled }: { filled: string[] }) {
  const [open, setOpen] = useState(false)
  const categories = ALL_CATEGORY_SEO.filter((c) => filled.includes(c.value))
  const hiddenCount = Math.max(0, categories.length - CATEGORIES_VISIBLE)
  return (
    <section aria-labelledby="categories-seo-title" className="space-y-3">
      <h2 id="categories-seo-title" className="text-sm uppercase tracking-widest text-zinc-500">
        Специалисты по категориям
      </h2>
      <div className="flex flex-wrap gap-2">
        {categories.map((cat, i) => (
          <Link
            key={cat.slug}
            href={`/specialists/${cat.slug}`}
            className={`${!open && i >= CATEGORIES_VISIBLE ? 'hidden' : ''} rounded-full border border-zinc-800 bg-zinc-950/70 hover:border-amber-500/50 hover:text-amber-200 px-3.5 py-1.5 text-xs text-zinc-400 transition`}
          >
            {cat.label}
          </Link>
        ))}
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="rounded-full border border-amber-500/30 px-3.5 py-1.5 text-xs text-amber-300 hover:border-amber-400 transition"
          >
            {open ? 'Свернуть' : `Все категории (+${hiddenCount})`}
          </button>
        )}
      </div>
    </section>
  )
}
