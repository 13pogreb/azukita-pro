'use client'

import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Footer from '@/components/Footer'
import { COURSES_LABEL, COURSES_SUBTITLE, DIGITAL_LABEL, DIGITAL_SUBTITLE } from '@/components/nav/links'
import {
  COURSE_FORMATS,
  PK_CATEGORIES,
  PK_FORMATS,
  formatPrice,
  pkError,
  type PkKind,
  type PkProduct,
} from '@/lib/prokonkurs'
import { digitalPrice } from '@/lib/digitalShop'
import { IconText } from '@/components/ui/Icon'

export default function PkCatalogClient({
  kind,
  initialProducts,
  initialAuthors = {},
}: {
  kind: PkKind
  initialProducts: PkProduct[] | null
  initialAuthors?: Record<string, string>
}) {
  const isCourse = kind === 'course'
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [products, setProducts] = useState<PkProduct[]>(initialProducts ?? [])
  const [authors, setAuthors] = useState<Record<string, string>>(initialAuthors)
  const [loading, setLoading] = useState(!initialProducts)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Все')
  const [format, setFormat] = useState('Все')

  useEffect(() => {
    if (initialProducts) return
    const load = async () => {
      let q = supabase.from('pk_products').select('*').eq('kind', kind).eq('is_active', true)
      if (isCourse) q = q.gte('price', 0.01)
      const { data, error } = await q.order('created_at', { ascending: false })
      if (error) {
        setError(pkError(error))
      } else {
        const list = (data || []) as PkProduct[]
        setProducts(list)
        const ids = [...new Set(list.map((p) => p.seller_id))]
        if (ids.length) {
          const { data: profs } = await supabase.from('profiles').select('id, full_name').in('id', ids)
          const map: Record<string, string> = {}
          ;(profs || []).forEach((p: { id: string; full_name: string | null }) => (map[p.id] = p.full_name || ''))
          setAuthors(map)
        }
      }
      setLoading(false)
    }
    load()
  }, [supabase, initialProducts, kind, isCourse])

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      (isCourse && (p.city || '').toLowerCase().includes(q)) ||
      (p.short_description || '').toLowerCase().includes(q) ||
      (authors[p.seller_id] || '').toLowerCase().includes(q)
    const matchesCategory = isCourse || category === 'Все' || p.category === category
    return matchesSearch && matchesCategory && (format === 'Все' || p.format === format)
  })

  const chip = (active: boolean) =>
    `${isCourse ? 'px-5 py-3 md:py-2.5' : 'px-4 py-2'} text-[10px] uppercase tracking-widest rounded-full border transition ${
      active
        ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500'
        : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-amber-500/50 hover:text-amber-100'
    }`

  const basePath = isCourse ? '/courses' : '/digital'

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="p-6 md:p-16 space-y-10 max-w-6xl mx-auto w-full">
        <div className="flex flex-col md:flex-row items-center justify-between border-b border-zinc-800 pb-8 gap-6">
          <div className="text-center md:text-left">
            <h1 className="text-4xl font-light tracking-wide text-amber-100">
              <IconText text={isCourse ? `🎓 ${COURSES_LABEL}` : `🎲 ${DIGITAL_LABEL}`} />
            </h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
              {isCourse ? COURSES_SUBTITLE : DIGITAL_SUBTITLE}
            </p>
          </div>
          <div className={`flex flex-wrap justify-center gap-3${isCourse ? ' w-full sm:w-auto' : ''}`}>
            <Link
              href={`${basePath}/my`}
              className="px-6 py-3 text-center bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
            >
              {isCourse ? 'Мои курсы' : 'Мои покупки и товары'}
            </Link>
          </div>
        </div>

        {isCourse ? (
          <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-6 text-sm text-zinc-400 leading-relaxed space-y-2">
            <p>
              Курсы для ведущих, DJ, аниматоров, танцоров и всех, кто работает на праздниках или только хочет прийти в ивент. Лучших выпускников приглашаем в команду AZUKITA. Нажмите
              «Записаться» — откроется чат с автором. Он напишет, как оплатить, вы переводите деньги напрямую автору и
              жмёте «Я оплатил». Как только автор подтвердит оплату, на странице заказа откроется доступ к курсу.
            </p>
            <p className="text-zinc-500">
              Вы специалист и хотите продавать свой курс?{' '}
              <Link href="/courses/my" className="text-amber-300 underline underline-offset-4">
                Добавьте его здесь
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-6 text-sm text-zinc-400 leading-relaxed">
            Как это работает: нажмите «Купить» и оплатите картой, Apple Pay или Google Pay. Регистрация не нужна. Сразу
            после оплаты откроется страница со ссылкой на скачивание. Цены окончательные, IVA включён, доставка 0 €.{' '}
            <Link href="/info/delivery" className="text-amber-300 underline underline-offset-4">
              Подробнее
            </Link>
          </div>
        )}

        <div className="bg-zinc-900/40 p-6 rounded-3xl border border-zinc-800/80 space-y-5">
          <input
            type="text"
            placeholder={
              isCourse ? 'Поиск: название, направление, город или автор...' : 'Поиск по названию, описанию или автору...'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-full px-6 py-4 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50"
          />
          {!isCourse && (
            <div className="flex flex-wrap gap-2 justify-center">
              {['Все', ...PK_CATEGORIES].map((c) => (
                <button key={c} type="button" onClick={() => setCategory(c)} className={chip(category === c)}>
                  {c}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2 justify-center">
            {['Все', ...(isCourse ? COURSE_FORMATS : PK_FORMATS)].map((f) => (
              <button key={f} type="button" onClick={() => setFormat(f)} className={chip(format === f)}>
                {f === 'Все' ? (isCourse ? 'Все курсы' : 'Любой формат') : f}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="text-center text-zinc-500 text-xs uppercase tracking-widest py-16">Загрузка...</div>
        ) : error ? (
          <div className="text-center text-red-400 text-sm py-16">{error}</div>
        ) : filtered.length === 0 ? (
          isCourse ? (
            <div className="text-center text-zinc-500 text-sm py-16 space-y-3">
              <p>{products.length === 0 ? 'Курсов пока нет. Станьте первым автором!' : 'Ничего не найдено'}</p>
              {products.length === 0 && (
                <Link
                  href="/courses/my"
                  className="inline-block px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest"
                >
                  Добавить курс
                </Link>
              )}
            </div>
          ) : (
            <div className="text-center text-zinc-500 text-sm py-16">
              {products.length === 0 ? 'Пока здесь пусто. Станьте первым автором!' : 'Ничего не найдено'}
            </div>
          )
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => (
              <div
                key={p.id}
                className="flex flex-col rounded-3xl border border-zinc-800/80 bg-zinc-900/60 overflow-hidden hover:border-amber-500/40 transition"
              >
                <Link href={`${basePath}/${p.id}`} className="block aspect-[16/10] bg-zinc-950">
                  {p.preview_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.preview_image_url} alt={p.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-4xl">
                      <IconText text={isCourse ? '🎓' : '🎲'} />
                    </div>
                  )}
                </Link>
                <div className="flex flex-col flex-1 p-5 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {isCourse ? (
                      <>
                        <span
                          className={`text-[10px] uppercase tracking-widest px-3 py-1 rounded-full border ${
                            p.format === 'Онлайн'
                              ? 'text-sky-300 bg-sky-500/10 border-sky-500/30'
                              : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                          }`}
                        >
                          <IconText text={p.format === 'Онлайн' ? '💻 Онлайн' : '📍 Офлайн'} />
                        </span>
                        {p.city && (
                          <span className="text-[10px] uppercase tracking-widest text-zinc-400 bg-zinc-950 px-3 py-1 rounded-full border border-zinc-800">
                            {p.city}
                          </span>
                        )}
                        <span className="text-[10px] uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                          {p.category}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[10px] uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                          {p.category}
                        </span>
                        <span className="text-[10px] uppercase tracking-widest text-zinc-400 bg-zinc-950 px-3 py-1 rounded-full border border-zinc-800">
                          {p.format}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-lg text-amber-100 leading-snug">{p.title}</h2>
                  {p.short_description && <p className="text-sm text-zinc-400 line-clamp-3">{p.short_description}</p>}
                  {isCourse ? (
                    <p className="text-xs text-zinc-500">Автор: {authors[p.seller_id] || 'Специалист'}</p>
                  ) : (
                    <p className="text-xs text-zinc-500">Цифровой товар · {p.brand || 'AZUKITA PRO'}</p>
                  )}
                  <div className="flex-1" />
                  <div className="flex items-center justify-between gap-3 pt-2">
                    <span className="text-xl font-light text-amber-300">
                      {isCourse ? formatPrice(p.price, p.currency) : formatPrice(digitalPrice(p.price).total)}
                      {!isCourse && <span className="block text-[10px] text-zinc-500">с IVA · доставка 0 €</span>}
                    </span>
                    {isCourse ? (
                      <Link
                        href={`/courses/${p.id}`}
                        className="px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[10px] uppercase tracking-widest"
                      >
                        Подробнее
                      </Link>
                    ) : (
                      <div className="flex gap-2">
                        <Link
                          href={`/digital/${p.id}`}
                          className="px-4 py-2 rounded-full border border-zinc-700 text-[10px] uppercase tracking-widest text-zinc-300 hover:border-amber-500/50"
                        >
                          Подробнее
                        </Link>
                        <Link
                          href={`/digital/${p.id}#buy`}
                          className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[10px] uppercase tracking-widest"
                        >
                          Купить
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <Footer />
    </main>
  )
}
