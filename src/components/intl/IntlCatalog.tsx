'use client'

import { useState } from 'react'
import SpecialistTile from '@/components/catalog/SpecialistTile'
import { INTL_CATEGORIES } from '@/lib/intl/categories'
import { profilePaths, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import type { IntlCard } from '@/lib/server/intlData'

const RANGES: [number, number][] = [[0, Infinity], [0, 300], [300.01, 800], [800.01, Infinity]]
const field = 'block w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-3 text-xs text-zinc-200'

export default function IntlCatalog({ lang, cards }: { lang: IntlLang; cards: IntlCard[] }) {
  const t = UI[lang].home_
  const tile = { ...UI[lang].tile, onRequest: UI[lang].onRequest }
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [budget, setBudget] = useState(0)
  const [sort, setSort] = useState(0)

  // В фильтре только категории, в которых есть анкеты
  const categories = Object.keys(INTL_CATEGORIES).filter((c) => cards.some((s) => s.values.includes(c)))
  const q = query.trim().toLowerCase()
  const list = cards.filter(
    (s) =>
      (!category || s.values.includes(category)) &&
      (!q || `${s.full_name} ${s.category} ${s.description || ''}`.toLowerCase().includes(q)) &&
      (budget === 0 || (s.amount !== null && s.amount >= RANGES[budget][0] && s.amount <= RANGES[budget][1]))
  )
  if (sort > 0) list.sort((a, b) => (a.amount === null ? 1 : b.amount === null ? -1 : sort === 1 ? a.amount - b.amount : b.amount - a.amount))
  const filtered = q !== '' || category !== '' || budget > 0 || sort > 0
  const chip = (on: boolean) =>
    `rounded-lg border px-3 py-2 text-xs transition ${on ? 'bg-amber-500 text-zinc-950 border-amber-500 font-semibold' : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-amber-500/50'}`

  return (
    <>
      <section id="catalog" className="scroll-mt-24 bg-zinc-900/40 p-4 md:p-6 rounded-3xl border border-zinc-800/80 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg text-amber-100 font-medium">{t.find}</h2>
          {filtered && (
            <button type="button" onClick={() => { setQuery(''); setCategory(''); setBudget(0); setSort(0) }} className="text-xs text-amber-300 hover:underline">
              {t.reset}
            </button>
          )}
        </div>
        <input type="search" aria-label={t.find} placeholder={t.search} value={query} onChange={(e) => setQuery(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/60" />
        <div className="space-y-3">
          <div className="text-xs text-zinc-400">{t.who}</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={!category} onClick={() => setCategory('')} className={chip(!category)}>{t.allCats}</button>
            {categories.map((c) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={chip(category === c)}>
                {INTL_CATEGORIES[c][lang].one}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-4 border-t border-zinc-800">
          <label className="min-w-0 text-xs text-zinc-400 space-y-1.5 block">
            {t.budget}
            <select value={budget} onChange={(e) => setBudget(Number(e.target.value))} className={field}>
              {t.budgets.map((b, i) => <option key={b} value={i}>{b}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-xs text-zinc-400 space-y-1.5 block">
            {t.sort}
            <select value={sort} onChange={(e) => setSort(Number(e.target.value))} className={field}>
              {t.sorts.map((b, i) => <option key={b} value={i}>{b}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <h2 className="text-lg text-amber-100">{t.list}</h2>
          <span className="text-xs text-zinc-500">{t.found}: {list.length}</span>
        </div>
        {list.length === 0 ? (
          <p className="az-card text-sm text-zinc-400">{t.nothing}</p>
        ) : (
          <div className="az-tiles">
            {list.map((s) => (
              <SpecialistTile key={s.id} spec={s} category={s.category} isTop={s.isTop} isPro={s.isPro} intl={{ ...tile, href: profilePaths(s.id)[lang] }} />
            ))}
          </div>
        )}
      </section>
    </>
  )
}
