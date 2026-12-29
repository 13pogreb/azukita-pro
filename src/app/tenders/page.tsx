'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useEffect, useMemo, useState } from 'react'
import Footer from '@/components/Footer'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { SPECIALIST_CATEGORIES, parseCategories } from '@/lib/categories'
import {
  MAX_OPEN_TENDERS,
  TENDER_LOCATIONS,
  TENDER_MIN_BUDGET,
  TENDER_STATUS_LABELS,
  TENDER_STATUS_STYLES,
  effectiveStatus,
  formatEuro,
  formatEventDate,
  minPriceFor,
  notifyTender,
  tenderError,
  timeLeft,
  todayIso,
  type Tender,
  type TenderBid,
} from '@/lib/tenders'
import Icon from '@/components/ui/Icon'
import { clearGuestDraft, readGuestDraft, saveGuestDraft } from '@/lib/guestDraft'

const DRAFT_KEY = 'azukita_tender_draft'
type Draft = { categories: string[]; eventDate: string; location: string; description: string; budgets: Record<string, string>; clientName: string; clientPhone: string }

type Tab = 'feed' | 'bids' | 'mine'

interface Me {
  id: string
  role: string
  full_name: string | null
  category: string | null
  moderation_status: string | null
}

const categoryLabel = (v: string) => SPECIALIST_CATEGORIES.find((c) => c.value === v)?.label || v

const inputCls =
  'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-3.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50'
const labelCls = 'block text-[10px] uppercase tracking-widest text-zinc-500 mb-2'

function StatusBadge({ tender }: { tender: Tender }) {
  const s = effectiveStatus(tender)
  return (
    <span className={`inline-block px-3 py-1 rounded-full border text-[10px] uppercase tracking-widest ${TENDER_STATUS_STYLES[s]}`}>
      {TENDER_STATUS_LABELS[s]}
    </span>
  )
}

function TenderCard({ tender, extra }: { tender: Tender; extra?: React.ReactNode }) {
  const open = effectiveStatus(tender) === 'open'
  return (
    <Link
      href={`/tenders/${tender.id}`}
      className="block rounded-3xl border border-zinc-800/80 bg-zinc-900/40 hover:border-amber-500/40 p-6 transition space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-amber-200 text-sm tracking-wide">
          {tender.pro_only && (
            <span className="mr-2 px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider bg-gradient-to-r from-amber-300 to-amber-400 text-zinc-950 font-bold">
              <Icon name="lock" className="az-ii" /> Только PRO
            </span>
          )}
          {categoryLabel(tender.category)}
        </span>
        <StatusBadge tender={tender} />
      </div>
      <div className="text-lg font-light text-zinc-100">
        {formatEventDate(tender.event_date)} · {tender.location}
      </div>
      <p className="text-sm text-zinc-400 line-clamp-2 whitespace-pre-line">{tender.description}</p>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-zinc-500">
        <span>
          Бюджет: <span className="text-zinc-200">{formatEuro(tender.budget)}</span>
        </span>
        <span>
          Мин. ставка: <span className="text-zinc-200">{formatEuro(tender.min_price_threshold)}</span>
        </span>
        {open && <span>Приём: {timeLeft(tender.expires_at)}</span>}
        {extra}
      </div>
    </Link>
  )
}

export default function TendersPage() {
  const router = useRouter()
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )

  const [loading, setLoading] = useState(true)
  const [me, setMe] = useState<Me | null>(null)
  const [tab, setTab] = useState<Tab>('mine')
  const [error, setError] = useState('')

  const [feed, setFeed] = useState<Tender[]>([])
  const [myBids, setMyBids] = useState<(TenderBid & { tender?: Tender })[]>([])
  const [mine, setMine] = useState<Tender[]>([])
  const [offerCounts, setOfferCounts] = useState<Record<string, number>>({})
  const [feedCategory, setFeedCategory] = useState('Все')

  // Форма создания
  const [showForm, setShowForm] = useState(true)
  const [categorySearch, setCategorySearch] = useState('')
  // Можно выбрать сразу несколько категорий: на каждую создаётся свой тендер
  const [categories, setCategories] = useState<string[]>([])
  const [eventDate, setEventDate] = useState('')
  const [location, setLocation] = useState('')
  const [description, setDescription] = useState('')
  const [budgets, setBudgets] = useState<Record<string, string>>({})
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  // Администратор может сразу сделать тендер закрытым проектом (только для AZUKITA PRO)
  const { user: currentUser } = useCurrentUser()
  const [proOnly, setProOnly] = useState(false)

  const isSpecialist = me?.role === 'specialist'
  const myCategories = parseCategories(me?.category)

  // Сколько тендеров только что создано за раз (/tenders?created=3)
  const [justCreated, setJustCreated] = useState(0)
  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get('created'))
    if (!n) return
    const timer = setTimeout(() => setJustCreated(n), 0)
    return () => clearTimeout(timer)
  }, [])

  // Поля из планера праздника: /tenders?category=Фотограф&date=2027-02-12&location=Alicante&budget=2500&desc=...
  const [prefilled, setPrefilled] = useState(false)
  // Гость заполнил форму, вошёл и вернулся: возвращаем заполненное
  const [restored, setRestored] = useState(false)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const cat = q.get('category')
    if (!cat && !q.get('desc')) return
    const timer = setTimeout(() => {
      if (cat && SPECIALIST_CATEGORIES.some((c) => c.value === cat)) setCategories([cat])
      const d = q.get('date')
      if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= todayIso()) setEventDate(d)
      const loc = q.get('location')
      if (loc) setLocation(loc.slice(0, 120))
      const b = q.get('budget')
      if (cat && b && Number(b) > 0) setBudgets({ [cat]: String(Math.round(Number(b))) })
      const desc = q.get('desc')
      if (desc) setDescription(desc.slice(0, 1500))
      setPrefilled(true)
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        setLoading(false)
        return
      }
      // Закрываем тендеры с истёкшим сроком (ошибку не показываем — это фоновая уборка)
      await supabase.rpc('quick_tender_close_expired')

      const { data: profile } = await supabase
        .from('profiles')
        .select('id, role, full_name, category, moderation_status')
        .eq('id', user.id)
        .maybeSingle()
      const meRow: Me = (profile as Me) || { id: user.id, role: 'client', full_name: null, category: null, moderation_status: null }
      setMe(meRow)
      let phone = ''
      try {
        phone = window.localStorage.getItem('azukita_tender_phone') || ''
      } catch {
        // localStorage может быть недоступен
      }
      const draft = readGuestDraft<Draft>(DRAFT_KEY)
      setClientName(draft?.clientName || meRow.full_name || '')
      setClientPhone(draft?.clientPhone || phone)
      if (draft) {
        setCategories((draft.categories || []).filter((v) => SPECIALIST_CATEGORIES.some((c) => c.value === v)))
        setEventDate(draft.eventDate && draft.eventDate >= todayIso() ? draft.eventDate : '')
        setLocation(draft.location || '')
        setDescription(draft.description || '')
        setBudgets(draft.budgets || {})
        setRestored(true)
      }
      const specialist = meRow.role === 'specialist'
      const q = new URLSearchParams(window.location.search)
      setTab(specialist && q.get('view') === 'feed' && !q.get('category') ? 'feed' : 'mine')

      const [mineRes, feedRes, bidsRes] = await Promise.all([
        supabase.from('quick_tenders').select('*').eq('client_id', user.id).order('created_at', { ascending: false }),
        specialist
          ? supabase
              .from('quick_tenders')
              .select('*')
              .eq('status', 'open')
              .neq('client_id', user.id)
              .gt('expires_at', new Date().toISOString())
              .order('event_date', { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        specialist
          ? supabase.from('quick_tender_bids').select('*').eq('specialist_id', user.id).order('updated_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ])
      const firstError = mineRes.error || feedRes.error || bidsRes.error
      if (firstError) {
        setError(tenderError(firstError))
        setLoading(false)
        return
      }
      const mineList = (mineRes.data || []) as Tender[]
      setMine(mineList)
      setShowForm(!q.get('created'))

      const feedList = (feedRes.data || []) as Tender[]
      setFeed(feedList)

      const bids = (bidsRes.data || []) as TenderBid[]
      if (bids.length) {
        const known: Record<string, Tender> = {}
        feedList.forEach((t) => (known[t.id] = t))
        const missing = bids.map((b) => b.tender_id).filter((id) => !known[id])
        if (missing.length) {
          const { data: more } = await supabase.from('quick_tenders').select('*').in('id', missing)
          ;((more || []) as Tender[]).forEach((t) => (known[t.id] = t))
        }
        setMyBids(bids.map((b) => ({ ...b, tender: known[b.tender_id] })))
      }

      if (mineList.length) {
        const { data: counts } = await supabase.rpc('quick_tender_offer_counts', { p_ids: mineList.map((t) => t.id) })
        const map: Record<string, number> = {}
        ;((counts || []) as { tender_id: string; offers: number }[]).forEach((c) => (map[c.tender_id] = c.offers))
        setOfferCounts(map)
      }
      setLoading(false)
    }
    load()
  }, [supabase])

  const budgetFor = (cat: string) => Number((budgets[cat] || '').replace(',', '.'))
  const validBudget = (cat: string) => Number.isFinite(budgetFor(cat)) && budgetFor(cat) >= TENDER_MIN_BUDGET

  // Открытых тендеров одновременно не больше 5 (то же правило в базе)
  const openMine = mine.filter((t) => effectiveStatus(t) === 'open').length
  const maxCategories = Math.max(0, MAX_OPEN_TENDERS - openMine)
  const toggleCategory = (value: string) => {
    setFormError('')
    if (categories.includes(value)) return setCategories(categories.filter((c) => c !== value))
    if (categories.length >= maxCategories) {
      return setFormError(
        openMine > 0
          ? `Сейчас можно выбрать не больше ${maxCategories}: одновременно открыто до ${MAX_OPEN_TENDERS} тендеров, у вас уже ${openMine}.`
          : `Можно выбрать не больше ${MAX_OPEN_TENDERS} специалистов за раз.`
      )
    }
    setCategories([...categories, value])
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!categories.length) return setFormError('Выберите, какой специалист нужен')
    if (!eventDate || eventDate < todayIso()) return setFormError('Укажите дату мероприятия (не раньше сегодняшней)')
    if (!location.trim()) return setFormError('Укажите город или место')
    if (description.trim().length < 10) return setFormError('Опишите задачу хотя бы парой предложений')
    if (categories.length > maxCategories) return setFormError(`Можно создать ещё ${maxCategories} тендеров.`)
    const invalid = categories.find(cat => !validBudget(cat))
    if (invalid) return setFormError(`Бюджет для «${categoryLabel(invalid)}» должен быть не меньше ${TENDER_MIN_BUDGET} €`)
    if (!clientName.trim()) return setFormError('Укажите ваше имя')
    if (clientPhone.replace(/\D/g, '').length < 6) return setFormError('Укажите телефон для связи')

    if (!me) {
      saveGuestDraft(DRAFT_KEY, { categories, eventDate, location, description, budgets, clientName, clientPhone } satisfies Draft)
      setSaving(true)
      window.location.href = `/auth?mode=signup&role=client&next=${encodeURIComponent('/tenders')}`
      return
    }

    setSaving(true)
    try {
      window.localStorage.setItem('azukita_tender_phone', clientPhone.trim())
    } catch {
      // не критично
    }
    // На каждую выбранную категорию — отдельный тендер: у каждого свой победитель
    const created: string[] = []
    let failure = ''
    for (const cat of categories) {
      const { data, error } = await supabase.rpc('quick_tender_create', {
        p_category: cat,
        p_event_date: eventDate,
        p_location: location.trim(),
        p_description: description.trim(),
        p_budget: budgetFor(cat),
        p_client_name: clientName.trim(),
        p_client_phone: clientPhone.trim(),
      })
      if (error || !data) {
        failure = `«${categoryLabel(cat)}»: ${tenderError(error)}`
        break
      }
      const id = data as string
      if (proOnly && currentUser?.is_admin) {
        const { error: flagError } = await supabase.rpc('admin_set_tender_pro_only', { p_tender_id: id, p_pro_only: true })
        if (flagError) {
          failure = 'Тендер создан, но не получилось сделать его закрытым. Проверьте, что запущен supabase/top-pro-club.sql.'
          created.push(id)
          notifyTender(id, 'new_tender')
          break
        }
      }
      created.push(id)
      notifyTender(id, 'new_tender')
    }

    if (!failure) {
      clearGuestDraft(DRAFT_KEY)
      if (created.length === 1) router.push(`/tenders/${created[0]}?created=1`)
      // Полная перезагрузка, чтобы список «Мои тендеры» подтянул все новые тендеры
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      else window.location.assign(`/tenders?created=${created.length}`)
      return
    }
    setSaving(false)
    if (!created.length) {
      setFormError(failure)
      return
    }
    // Часть тендеров создана: показываем их в списке, в форме оставляем остальные категории
    clearGuestDraft(DRAFT_KEY)
    setCategories((prev) => prev.slice(created.length))
    setFormError(`Опубликовано тендеров: ${created.length}. Остальные не получилось: ${failure}`)
    if (me) {
      const { data: fresh } = await supabase
        .from('quick_tenders')
        .select('*')
        .eq('client_id', me.id)
        .order('created_at', { ascending: false })
      if (fresh) setMine(fresh as Tender[])
    }
  }

  const visibleFeed = feed.filter((t) => feedCategory === 'Все' || t.category === feedCategory)
  const bidByTender = Object.fromEntries(myBids.map((b) => [b.tender_id, b]))

  const tabBtn = (id: Tab, label: string, count?: number) => (
    <button
      key={id}
      type="button"
      onClick={() => setTab(id)}
      className={`px-5 py-2.5 rounded-full text-xs uppercase tracking-wider border transition ${
        tab === id
          ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500'
          : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-amber-500/50 hover:text-amber-100'
      }`}
    >
      {label}
      {count ? ` · ${count}` : ''}
    </button>
  )

  // Одна и та же форма для гостя и для клиента в кабинете
  // Функция, а не готовый блок: внутри читается сегодняшняя дата, при сборке страницы это запрещено
  const renderTenderForm = () => (
                  <form
                    onSubmit={handleCreate}
                    className="rounded-3xl border border-amber-500/20 bg-zinc-900/50 p-6 md:p-8 space-y-6"
                  >
                    {prefilled && (
                      <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-200">
                        <Icon name="spark" className="az-ii" /> Мы уже заполнили часть полей. Проверьте и допишите детали.
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4">
                      <h2 className="text-xl font-light text-amber-100">Новый тендер</h2>
                      {mine.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowForm(false)}
                          className="text-xs uppercase tracking-widest text-zinc-500 hover:text-zinc-300"
                        >
                          Скрыть
                        </button>
                      )}
                    </div>

                    <div>
                      <span className={labelCls}>Кто нужен</span>
                      <p className="text-xs text-zinc-500 -mt-1 mb-3">
                        Можно выбрать сразу несколько: например, ведущего, фотографа и диджея. Каждому направлению уйдёт
                        отдельный тендер, и вы выберете исполнителя в каждом.
                      </p>
                      <input type="search" value={categorySearch} onChange={e => setCategorySearch(e.target.value)} placeholder="Поиск категории" className={`${inputCls} mb-3`} />
                      <div className="flex flex-wrap gap-2">
                        {SPECIALIST_CATEGORIES.filter(c => categories.includes(c.value) || `${c.value} ${c.label}`.toLowerCase().includes(categorySearch.toLowerCase().trim())).map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            aria-pressed={categories.includes(c.value)}
                            onClick={() => toggleCategory(c.value)}
                            className={`px-4 py-2.5 rounded-full border text-xs transition ${
                              categories.includes(c.value)
                                ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500'
                                : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/50'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-5">
                      <label className="block">
                        <span className={labelCls}>Дата мероприятия</span>
                        <input
                          type="date"
                          min={todayIso()}
                          value={eventDate}
                          onChange={(e) => setEventDate(e.target.value)}
                          className={`${inputCls} [color-scheme:dark]`}
                        />
                      </label>
                      <label className="block">
                        <span className={labelCls}>Город / место</span>
                        <input
                          list="tender-locations"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="Например, Torrevieja"
                          maxLength={120}
                          className={inputCls}
                        />
                        <datalist id="tender-locations">
                          {TENDER_LOCATIONS.map((l) => (
                            <option key={l} value={l} />
                          ))}
                        </datalist>
                      </label>
                    </div>

                    <label className="block">
                      <span className={labelCls}>Задача и формат</span>
                      <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={4}
                        maxLength={1500}
                        placeholder="Например: свадьба на 60 гостей на вилле, нужен ведущий на 5 часов, программа на русском и испанском."
                        className={`${inputCls} resize-none`}
                      />
                      <span className="block text-right text-[10px] text-zinc-600 mt-1">{description.length} / 1500</span>
                    </label>

                    <div className="space-y-4">
                      <h3 className="text-amber-100">Бюджет по категориям</h3>
                      {categories.length === 0 && <p className="text-sm text-zinc-500">Выберите нужные категории выше.</p>}
                      {categories.map(cat => (
                        <div key={cat} className="rounded-2xl border border-zinc-800 p-4 space-y-2">
                          <label className="block">
                            <span className={labelCls}>{categoryLabel(cat)} · бюджет, €</span>
                            <input required type="number" inputMode="decimal" min={TENDER_MIN_BUDGET} step="1" value={budgets[cat] || ''} onChange={e => setBudgets(prev => ({ ...prev, [cat]: e.target.value }))} placeholder="Например, 800" className={inputCls} />
                          </label>
                          <p className="text-xs text-zinc-400">{validBudget(cat) ? 'Предложения от ' + formatEuro(minPriceFor(budgetFor(cat))) + ' (65% бюджета)' : 'Минимальный бюджет — ' + TENDER_MIN_BUDGET + ' €'}</p>
                        </div>
                      ))}
                    </div>

                    <div className="grid md:grid-cols-2 gap-5">
                      <label className="block">
                        <span className={labelCls}>Ваше имя</span>
                        <input value={clientName} onChange={(e) => setClientName(e.target.value)} maxLength={100} className={inputCls} />
                      </label>
                      <label className="block">
                        <span className={labelCls}>Телефон</span>
                        <input
                          type="tel"
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          placeholder="+34 ..."
                          maxLength={40}
                          className={inputCls}
                        />
                      </label>
                    </div>
                    <p className="text-xs text-zinc-500 -mt-2">
                      Имя и телефон увидит только специалист, которого вы выберете. Остальные видят лишь дату, город, задачу и
                      бюджет.
                    </p>

                    {currentUser?.is_admin && (
                      <label className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4 cursor-pointer">
                        <input type="checkbox" checked={proOnly} onChange={(e) => setProOnly(e.target.checked)} className="mt-1 accent-amber-500" />
                        <span className="text-sm text-amber-100">
                          <Icon name="lock" className="az-ii" /> Закрытый проект (только AZUKITA PRO)
                          <span className="block text-xs text-zinc-400 mt-0.5">
                            Тендер увидят только участники клуба любой категории. Эту галочку видите только вы как администратор.
                          </span>
                        </span>
                      </label>
                    )}

                    {restored && me && (
                      <p className="text-sm text-emerald-300">Мы сохранили то, что вы заполнили. Проверьте и запустите тендер.</p>
                    )}
                    {!me && (
                      <p className="text-xs text-zinc-500">
                        Дальше попросим войти или зарегистрироваться, чтобы вы получили предложения. Заполненное не потеряется.
                      </p>
                    )}
                    {formError && <div className="text-sm text-red-400">{formError}</div>}

                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full py-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
                    >
                      {saving
                        ? 'Публикуем...'
                        : categories.length > 1
                          ? `Запустить ${categories.length} ${categories.length < 5 ? 'тендера' : 'тендеров'}`
                          : 'Запустить тендер'}
                    </button>
                  </form>
  )

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="px-4 py-6 md:p-16 space-y-10 max-w-5xl mx-auto w-full">
        <div className="flex flex-col md:flex-row items-center justify-between border-b border-zinc-800 pb-8 gap-6">
          <div className="text-center md:text-left">
            <h1 className="text-4xl font-light tracking-wide text-amber-100"><Icon name="bolt" className="az-ii" /> Быстрый тендер</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
              Ваш бюджет — предложения от свободных специалистов
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {[
            ['1', 'Опишите событие', 'Кто нужен, дата, город и ваш бюджет. Это займёт минуту.'],
            ['2', 'Получите предложения', 'Свободные специалисты присылают свою цену и пару слов о себе.'],
            ['3', 'Выберите лучшее', 'Сравните предложения вслепую и выберите одно — откроется чат с исполнителем.'],
          ].map(([n, title, text]) => (
            <div key={n} className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-6">
              <div className="w-8 h-8 rounded-full bg-amber-500/15 text-amber-300 flex items-center justify-center text-sm mb-4">
                {n}
              </div>
              <div className="text-zinc-100 mb-1">{title}</div>
              <p className="text-sm text-zinc-500 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="text-center text-xs uppercase tracking-widest text-zinc-500 py-16">Загрузка...</div>
        ) : !me ? (
          <div className="space-y-4">
            {renderTenderForm()}
            <p className="text-center text-sm text-zinc-400">
              Уже есть аккаунт или вы специалист?{' '}
              <Link href={`/auth?next=${encodeURIComponent('/tenders')}`} className="text-amber-300 underline underline-offset-4">
                Войти
              </Link>
            </p>
          </div>
        ) : error ? (
          <div className="rounded-3xl border border-red-500/30 bg-red-500/5 p-6 text-sm text-red-300">{error}</div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 justify-center md:justify-start">
              {tabBtn('mine', 'Создать тендер / Мои тендеры', mine.length)}
              {isSpecialist && tabBtn('feed', 'Лента тендеров', feed.length)}
              {isSpecialist && tabBtn('bids', 'Мои отклики', myBids.length)}
            </div>

            {tab === 'feed' && isSpecialist && (
              <section className="space-y-5">
                {me.moderation_status !== 'approved' && (
                  <div className="rounded-3xl border border-amber-500/30 bg-amber-500/5 p-5 text-sm text-amber-200">
                    Откликаться на тендеры можно после того, как администратор одобрит вашу анкету.
                  </div>
                )}
                {myCategories.length === 0 && (
                  <div className="rounded-3xl border border-amber-500/30 bg-amber-500/5 p-5 text-sm text-amber-200">
                    Выберите свои категории в{' '}
                    <Link href="/dashboard" className="underline">
                      личном кабинете
                    </Link>
                    , чтобы видеть тендеры.
                  </div>
                )}
                {myCategories.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {['Все', ...myCategories].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setFeedCategory(c)}
                        className={`px-4 py-2 text-[10px] uppercase tracking-widest rounded-full border transition ${
                          feedCategory === c
                            ? 'bg-amber-500/15 text-amber-200 border-amber-500/50'
                            : 'bg-zinc-950 text-zinc-500 border-zinc-800 hover:text-amber-100'
                        }`}
                      >
                        {c === 'Все' ? 'Все мои категории' : categoryLabel(c)}
                      </button>
                    ))}
                  </div>
                )}
                {visibleFeed.length === 0 ? (
                  <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-10 text-center text-sm text-zinc-500">
                    Сейчас открытых тендеров в ваших категориях нет. Мы пришлём уведомление в Telegram, когда появится
                    новый.
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {visibleFeed.map((t) => (
                      <TenderCard
                        key={t.id}
                        tender={t}
                        extra={
                          bidByTender[t.id] ? (
                            <span className="text-emerald-300">Ваш отклик: {formatEuro(bidByTender[t.id].price)}</span>
                          ) : (
                            <span className="text-amber-300">Откликнуться →</span>
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === 'bids' && isSpecialist && (
              <section className="grid gap-4">
                {myBids.length === 0 ? (
                  <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-10 text-center text-sm text-zinc-500">
                    Вы ещё не откликались на тендеры.
                  </div>
                ) : (
                  myBids.map((b) =>
                    b.tender ? (
                      <TenderCard
                        key={b.id}
                        tender={b.tender}
                        extra={
                          <span
                            className={
                              b.status === 'won'
                                ? 'text-emerald-300'
                                : b.status === 'rejected'
                                  ? 'text-zinc-500'
                                  : 'text-amber-300'
                            }
                          >
                            Ваша цена {formatEuro(b.price)} ·{' '}
                            {b.status === 'won'
                              ? 'вас выбрали 🏆'
                              : b.status === 'rejected'
                                ? 'выбрано другое предложение'
                                : 'ждёт решения клиента'}
                          </span>
                        }
                      />
                    ) : null
                  )
                )}
              </section>
            )}

            {tab === 'mine' && (
              <section className="space-y-6">
                {justCreated > 1 && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 px-5 py-4 text-sm text-emerald-200">
                    <Icon name="check" className="az-ii" /> Опубликовано тендеров: {justCreated}. Специалисты каждого направления уже получили уведомление. Предложения
                    появятся в карточках ниже.
                  </div>
                )}
                {!showForm ? (
                  <button
                    type="button"
                    onClick={() => setShowForm(true)}
                    className="w-full md:w-auto px-8 py-4 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
                  >
                    + Запустить новый тендер
                  </button>
                ) : (
                  renderTenderForm()
                )}

                {mine.length > 0 && (
                  <div className="grid gap-4">
                    {mine.map((t) => (
                      <TenderCard
                        key={t.id}
                        tender={t}
                        extra={<span className="text-amber-300">Предложений: {offerCounts[t.id] || 0}</span>}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
      <Footer />
    </main>
  )
}
