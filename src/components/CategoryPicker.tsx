'use client'

import { useState } from 'react'
import { CATEGORY_GROUPS, SPECIALIST_CATEGORIES } from '@/lib/categories'

// Выбор направлений специалиста при регистрации
export default function CategoryPicker({
  categories,
  setCategories,
}: {
  categories: string[]
  setCategories: (update: (prev: string[]) => string[]) => void
}) {
  const [categoryQuery, setCategoryQuery] = useState('')
  const q = categoryQuery.trim().toLowerCase()

  return (
    <section className="space-y-3 rounded-xl border border-slate-700 p-3">
      <div><h2 className="text-sm font-semibold text-amber-200">Чем вы занимаетесь?</h2><p className="text-xs text-slate-400 mt-1">Выберите одно или несколько направлений. Они появятся в вашей анкете.</p></div>
      <input type="search" aria-label="Поиск категории" placeholder="Поиск категории..." value={categoryQuery} onChange={e => setCategoryQuery(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"/>
      {categories.length > 0 && <div className="flex flex-wrap gap-1.5">{categories.map(c => <button key={c} type="button" onClick={() => setCategories(prev => prev.filter(v => v !== c))} className="rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-1.5 text-xs text-amber-200" aria-label={'Удалить ' + c}>{c} ×</button>)}</div>}
      <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
        {CATEGORY_GROUPS.map(g => {
          const matches = g.values.filter(v => (v + ' ' + (SPECIALIST_CATEGORIES.find(c => c.value === v)?.label || '')).toLowerCase().includes(q))
          return matches.length > 0 && <div key={g.label} className="space-y-1.5"><h3 className="text-xs font-medium text-slate-400">{g.label}</h3><div className="flex flex-wrap gap-1.5">{matches.map(c => <button key={c} type="button" aria-pressed={categories.includes(c)} onClick={() => setCategories(prev => prev.includes(c) ? prev.filter(v => v !== c) : [...prev,c])} className={`rounded-lg border px-2.5 py-2 text-xs transition ${categories.includes(c) ? 'bg-amber-500 border-amber-500 text-slate-950 font-medium' : 'border-slate-700 bg-slate-800 text-slate-200'}`}>{categories.includes(c) ? '✓ ' : ''}{c}</button>)}</div></div>
        })}
        {!SPECIALIST_CATEGORIES.some(c => (c.value + ' ' + c.label).toLowerCase().includes(q)) && <p className="text-xs text-slate-400">Ничего не найдено. Попробуйте другое название.</p>}
      </div>
      <p className="text-xs text-slate-400">Выбрано: {categories.length}</p>
    </section>
  )
}
