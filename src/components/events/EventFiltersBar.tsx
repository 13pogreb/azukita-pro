'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import {
  EVENT_CATEGORIES,
  EVENT_CITIES,
  filtersToQuery,
  provinceRu,
  isSeoRegion,
  type EventFilters,
  type WhenFilter,
} from '@/lib/events'
import { PROVINCES } from '@/lib/geography'

// Фильтры афиши. Меняют адрес страницы (?city=…&category=…), а сервер отдаёт нужные 12 событий.
const WHEN: { value: WhenFilter; label: string }[] = [
  { value: 'all', label: 'Все даты' },
  { value: 'today', label: 'Сегодня' },
  { value: 'tomorrow', label: 'Завтра' },
  { value: 'weekend', label: 'Выходные' },
  { value: 'dates', label: 'Выбрать даты' },
]

const chip = (on: boolean) =>
  `px-4 py-2 rounded-full text-xs whitespace-nowrap border transition ${
    on ? 'bg-amber-500 border-amber-500 text-zinc-950 font-bold' : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-600'
  }`
const select =
  'bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2.5 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50'

export default function EventFiltersBar({ initial }: { initial: EventFilters }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [q, setQ] = useState(initial.q)
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)

  const go = (patch: Partial<EventFilters>) => {
    const next = { ...initial, q, from, to, ...patch, page: 1 }
    start(() => router.push(`/events${filtersToQuery(next)}`, { scroll: false }))
  }
  const cities = EVENT_CITIES.filter((c) => !initial.province || c.province === initial.province)

  return (
    <div className={`space-y-4 ${pending ? 'opacity-60' : ''} transition`}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          go({ q: q.trim() })
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Поиск по названию"
          maxLength={80}
          className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-full px-5 py-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50"
        />
        <button className="px-5 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
          Найти
        </button>
      </form>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {WHEN.map((w) => (
          <button key={w.value} type="button" onClick={() => go({ when: w.value })} className={chip(initial.when === w.value)}>
            {w.label}
          </button>
        ))}
      </div>
      {initial.when === 'dates' && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          с
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={select} />
          по
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={select} />
          <button type="button" onClick={() => go({ when: 'dates', from, to })} className={chip(false)}>
            Показать
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <select aria-label="Провинция" value={initial.province} onChange={(e) => go({ province: e.target.value, city: '' })} className={select}>
          <option value="">Вся Коста-Бланка</option>
          {PROVINCES.filter((p) => isSeoRegion(p)).map((p) => (
            <option key={p} value={p}>
              {provinceRu(p)}
            </option>
          ))}
        </select>
        <select aria-label="Город" value={initial.city} onChange={(e) => go({ city: e.target.value })} className={select}>
          <option value="">Все города</option>
          {cities.map((c) => (
            <option key={c.name} value={c.name}>
              {c.ru}
            </option>
          ))}
        </select>
        <select aria-label="Категория" value={initial.category} onChange={(e) => go({ category: e.target.value })} className={select}>
          <option value="">Все категории</option>
          {EVENT_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.emoji} {c.label}
            </option>
          ))}
        </select>
        <select aria-label="Цена" value={initial.price} onChange={(e) => go({ price: e.target.value as EventFilters['price'] })} className={select}>
          <option value="">Платные и бесплатные</option>
          <option value="free">Только бесплатные</option>
          <option value="paid">Только платные</option>
        </select>
      </div>
    </div>
  )
}
