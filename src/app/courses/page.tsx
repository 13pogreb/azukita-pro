'use client'

import { createBrowserClient } from '@supabase/ssr'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Footer from '@/components/Footer'
import { COURSE_FORMATS, formatPrice, pkError, type PkProduct } from '@/lib/prokonkurs'

// Раздел «Обучение»: онлайн и офлайн курсы от специалистов. Без фильтра по категориям,
// только поиск и переключатель формата.
export default function CoursesCatalog() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [courses, setCourses] = useState<PkProduct[]>([])
  const [authors, setAuthors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [format, setFormat] = useState('Все')

  useEffect(() => {
    const load = async () => {
      const { data, error } = await supabase
        .from('pk_products')
        .select('*')
        .eq('kind', 'course')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
      if (error) {
        setError(pkError(error))
      } else {
        const list = (data || []) as PkProduct[]
        setCourses(list)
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
  }, [supabase])

  const filtered = courses.filter((c) => {
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q) ||
      (c.short_description || '').toLowerCase().includes(q) ||
      (authors[c.seller_id] || '').toLowerCase().includes(q)
    return matchesSearch && (format === 'Все' || c.format === format)
  })

  const chip = (active: boolean) =>
    `px-5 py-3 md:py-2.5 text-[10px] uppercase tracking-widest rounded-full border transition ${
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
            <h1 className="text-4xl font-light tracking-wide text-amber-100 mt-3">🎓 Обучение</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
              Онлайн и офлайн курсы от практиков ивент-индустрии
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap justify-center gap-3 w-full sm:w-auto">
            <Link
              href="/courses/my"
              className="px-6 py-3 text-center bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
            >
              Мои курсы
            </Link>
            <Link
              href="/dashboard"
              className="px-6 py-3 text-center bg-zinc-900 border border-zinc-800 hover:border-amber-500/50 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition"
            >
              Личный кабинет
            </Link>
          </div>
        </div>

        <div className="rounded-3xl border border-zinc-800/80 bg-zinc-900/40 p-6 text-sm text-zinc-400 leading-relaxed space-y-2">
          <p>
            Курсы для ведущих, диджеев, танцоров, кальянщиков, кейтеринга и всех, кто работает на праздниках. Нажмите
            «Записаться» — откроется чат с автором. Он напишет, как оплатить, вы переводите деньги напрямую автору и жмёте
            «Я оплатил». Как только автор подтвердит оплату, на странице заказа откроется доступ к курсу.
          </p>
          <p className="text-zinc-500">
            Вы специалист и хотите продавать свой курс?{' '}
            <Link href="/courses/my" className="text-amber-300 underline underline-offset-4">
              Добавьте его здесь
            </Link>
            .
          </p>
        </div>

        <div className="bg-zinc-900/40 p-6 rounded-3xl border border-zinc-800/80 space-y-5">
          <input
            type="text"
            placeholder="Поиск: название, направление, город или автор..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-full px-6 py-4 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50"
          />
          <div className="flex flex-wrap gap-2 justify-center">
            {['Все', ...COURSE_FORMATS].map((f) => (
              <button key={f} type="button" onClick={() => setFormat(f)} className={chip(format === f)}>
                {f === 'Все' ? 'Все курсы' : f}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="text-center text-zinc-500 text-xs uppercase tracking-widest py-16">Загрузка...</div>
        ) : error ? (
          <div className="text-center text-red-400 text-sm py-16">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="text-center text-zinc-500 text-sm py-16 space-y-3">
            <p>{courses.length === 0 ? 'Курсов пока нет. Станьте первым автором!' : 'Ничего не найдено'}</p>
            {courses.length === 0 && (
              <Link
                href="/courses/my"
                className="inline-block px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest"
              >
                Добавить курс
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((c) => (
              <div
                key={c.id}
                className="flex flex-col rounded-3xl border border-zinc-800/80 bg-zinc-900/60 overflow-hidden hover:border-amber-500/40 transition"
              >
                <Link href={`/courses/${c.id}`} className="block aspect-[16/10] bg-zinc-950">
                  {c.preview_image_url ? (
                    <img src={c.preview_image_url} alt={c.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-4xl">🎓</div>
                  )}
                </Link>
                <div className="flex flex-col flex-1 p-5 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`text-[10px] uppercase tracking-widest px-3 py-1 rounded-full border ${
                        c.format === 'Онлайн'
                          ? 'text-sky-300 bg-sky-500/10 border-sky-500/30'
                          : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                      }`}
                    >
                      {c.format === 'Онлайн' ? '💻 Онлайн' : '📍 Офлайн'}
                    </span>
                    {c.city && (
                      <span className="text-[10px] uppercase tracking-widest text-zinc-400 bg-zinc-950 px-3 py-1 rounded-full border border-zinc-800">
                        {c.city}
                      </span>
                    )}
                    <span className="text-[10px] uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                      {c.category}
                    </span>
                  </div>
                  <h2 className="text-lg text-amber-100 leading-snug">{c.title}</h2>
                  {c.short_description && <p className="text-sm text-zinc-400 line-clamp-3">{c.short_description}</p>}
                  <p className="text-xs text-zinc-500">Автор: {authors[c.seller_id] || 'Специалист'}</p>
                  <div className="flex-1" />
                  <div className="flex items-center justify-between gap-3 pt-2">
                    <span className="text-xl font-light text-amber-300">{formatPrice(c.price, c.currency)}</span>
                    <Link
                      href={`/courses/${c.id}`}
                      className="px-5 py-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[10px] uppercase tracking-widest"
                    >
                      Подробнее
                    </Link>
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
