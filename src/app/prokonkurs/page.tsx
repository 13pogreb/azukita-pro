'use client'

import { createBrowserClient } from '@supabase/ssr'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Footer from '@/components/Footer'
import { PK_CATEGORIES, PK_FORMATS, formatPrice, pkError, type PkProduct } from '@/lib/prokonkurs'

export default function ProKonkursCatalog() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [products, setProducts] = useState<PkProduct[]>([])
  const [sellers, setSellers] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Все')
  const [format, setFormat] = useState('Все')

  useEffect(() => {
    const load = async () => {
      const { data, error } = await supabase
        .from('pk_products')
        .select('*')
        .eq('kind', 'konkurs')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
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
          setSellers(map)
        }
      }
      setLoading(false)
    }
    load()
  }, [supabase])

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      p.title.toLowerCase().includes(q) ||
      (p.short_description || '').toLowerCase().includes(q) ||
      (sellers[p.seller_id] || '').toLowerCase().includes(q)
    return matchesSearch && (category === 'Все' || p.category === category) && (format === 'Все' || p.format === format)
  })

  const chip = (active: boolean) =>
    `px-4 py-2 text-[10px] uppercase tracking-widest rounded-full border transition ${
      active
        ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500'
        : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-amber-500/50 hover:text-amber-100'
    }`

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="p-6 md:p-16 space-y-10 max-w-6xl mx-auto w-full">
        <div className="flex flex-col md:flex-row items-center justify-between border-b border-zinc-800 pb-8 gap-6">
          <div className="text-center md:text-left">
            <Link href="/" className="inline-block py-3 -my-3 text-xs uppercase tracking-widest text-zinc-500 hover:text-amber-400 transition">
              ← AZUKITA PRO
            </Link>
            <h1 className="text-4xl font-light tracking-wide text-amber-100 mt-3">ProKonkurs</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
              Конкурсы, сценарии и интерактивы от ведущих
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/prokonkurs/my"
              className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
            >
              Мои покупки и товары
            </Link>
            <Link
              href="/dashboard"
              className="px-6 py-3 bg-zinc-900 border border-zinc-800 hover:border-amber-500/50 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition"
            >
              Личный кабинет
            </Link>
          </div>
        </div>

        <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-6 text-sm text-zinc-400 leading-relaxed">
          Как это работает: нажмите «Купить» — откроется чат с автором. Он напишет, как удобно оплатить, вы переводите
          деньги напрямую автору и жмёте «Я оплатил». Как только автор подтвердит оплату, на странице заказа сразу
          откроется ссылка на материал.
        </div>

        <div className="bg-zinc-900/40 p-6 rounded-3xl border border-zinc-800/80 space-y-5">
          <input
            type="text"
            placeholder="Поиск по названию, описанию или автору..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-full px-6 py-4 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50"
          />
          <div className="flex flex-wrap gap-2 justify-center">
            {['Все', ...PK_CATEGORIES].map((c) => (
              <button key={c} type="button" onClick={() => setCategory(c)} className={chip(category === c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 justify-center">
            {['Все', ...PK_FORMATS].map((f) => (
              <button key={f} type="button" onClick={() => setFormat(f)} className={chip(format === f)}>
                {f === 'Все' ? 'Любой формат' : f}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="text-center text-zinc-500 text-xs uppercase tracking-widest py-16">Загрузка...</div>
        ) : error ? (
          <div className="text-center text-red-400 text-sm py-16">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="text-center text-zinc-500 text-sm py-16">
            {products.length === 0 ? 'Пока здесь пусто. Станьте первым автором!' : 'Ничего не найдено'}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => (
              <div
                key={p.id}
                className="flex flex-col rounded-3xl border border-zinc-800/80 bg-zinc-900/60 overflow-hidden hover:border-amber-500/40 transition"
              >
                <Link href={`/prokonkurs/${p.id}`} className="block aspect-[16/10] bg-zinc-950">
                  {p.preview_image_url ? (
                    <img src={p.preview_image_url} alt={p.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-4xl">🎲</div>
                  )}
                </Link>
                <div className="flex flex-col flex-1 p-5 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <span className="text-[10px] uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                      {p.category}
                    </span>
                    <span className="text-[10px] uppercase tracking-widest text-zinc-400 bg-zinc-950 px-3 py-1 rounded-full border border-zinc-800">
                      {p.format}
                    </span>
                  </div>
                  <h2 className="text-lg text-amber-100 leading-snug">{p.title}</h2>
                  {p.short_description && <p className="text-sm text-zinc-400 line-clamp-3">{p.short_description}</p>}
                  <p className="text-xs text-zinc-500">Автор: {sellers[p.seller_id] || 'Специалист'}</p>
                  <div className="flex-1" />
                  <div className="flex items-center justify-between gap-3 pt-2">
                    <span className="text-xl font-light text-amber-300">{formatPrice(p.price, p.currency)}</span>
                    <div className="flex gap-2">
                      <Link
                        href={`/prokonkurs/${p.id}`}
                        className="px-4 py-2 rounded-full border border-zinc-700 text-[10px] uppercase tracking-widest text-zinc-300 hover:border-amber-500/50"
                      >
                        Подробнее
                      </Link>
                      <Link
                        href={`/prokonkurs/${p.id}#buy`}
                        className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[10px] uppercase tracking-widest"
                      >
                        Купить
                      </Link>
                    </div>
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
