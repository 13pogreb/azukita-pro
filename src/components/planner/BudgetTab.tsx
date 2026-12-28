'use client'

import Link from 'next/link'
import { useState } from 'react'
import { getOccasion } from '@/lib/planner/templates'
import {
  catalogHref,
  euro,
  formatDay,
  isoToday,
  requestPrice,
  tenderDescription,
  tenderHref,
  type PlannerBudgetItem,
  type PlannerExpense,
  type PlannerProject,
  type PlannerRequest,
  type PlannerTeamMember,
} from '@/lib/planner/core'
import type { PlannerCtx } from './types'
import { Bar, btnAmber, btnGhost, btnPrimary, cardCls, inputCls, labelCls, sectionTitle } from './ui'
import Icon from '@/components/ui/Icon'

const PAID_STATUSES = ['paid', 'completed']

// Заказы на сайте, которые уже оплачены или выполнены, считаются расходом сами
export function siteOrders(items: PlannerBudgetItem[], team: PlannerTeamMember[], requests: PlannerRequest[]) {
  return team
    .filter((m) => m.status === 'site' && m.request_id)
    .map((m) => {
      const r = requests.find((x) => x.id === m.request_id)
      if (!r || !PAID_STATUSES.includes(r.status)) return null
      const item = items.find((i) => i.category && i.category === m.category)
      return { member: m, request: r, amount: requestPrice(r), itemId: item?.id || null }
    })
    .filter(Boolean) as { member: PlannerTeamMember; request: PlannerRequest; amount: number; itemId: string | null }[]
}

export function spentByItem(items: PlannerBudgetItem[], expenses: PlannerExpense[], team: PlannerTeamMember[], requests: PlannerRequest[]) {
  const map: Record<string, number> = {}
  expenses.forEach((x) => {
    const k = x.item_id || 'none'
    map[k] = (map[k] || 0) + x.amount
  })
  siteOrders(items, team, requests).forEach((o) => {
    const k = o.itemId || 'none'
    map[k] = (map[k] || 0) + o.amount
  })
  return map
}

const BUDGET_TIPS = [
  'Пятница, воскресенье и межсезонье заметно дешевле летней субботы.',
  'Один гость — это не только банкет: ещё декор, торт, подарок и трансфер.',
  'Уточняйте, входит ли в цену IVA 21% и сервисный сбор.',
  'Если заказываете организацию под ключ с агентством AZUKITA, заложите ещё 10–15% бюджета.',
  'Оставьте 5–10% в запасе на непредвиденное.',
  'Быстрый тендер помогает получить несколько предложений в рамках вашей суммы.',
]

export default function BudgetTab({ ctx }: { ctx: PlannerCtx }) {
  const { project, items, expenses, team, requests } = ctx
  const occ = getOccasion(project.occasion)
  const planned = items.reduce((s, i) => s + i.planned, 0)
  const spentMap = spentByItem(items, expenses, team, requests)
  const spent = Object.values(spentMap).reduce((s, v) => s + v, 0)
  const total = project.budget_total || 0
  const orders = siteOrders(items, team, requests)
  const [showHint, setShowHint] = useState(planned === 0)

  return (
    <div className="space-y-6">
      {/* Сводка */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Общий бюджет" value={total ? euro(total) : '—'} action={<TotalEditor ctx={ctx} />} />
        <Stat label="Разложено по статьям" value={euro(planned)} warn={total > 0 && planned > total} note={total > 0 && planned > total ? 'больше общего бюджета' : undefined} />
        <Stat label="Потрачено" value={euro(spent)} />
        <Stat
          label="Осталось"
          value={euro((total || planned) - spent)}
          warn={(total || planned) - spent < 0}
          note={(total || planned) > 0 ? undefined : 'укажите бюджет'}
        />
      </section>

      {/* Подсказка распределения */}
      <section className={`${cardCls} p-6 md:p-8 space-y-5`}>
        <button type="button" onClick={() => setShowHint((v) => !v)} className="w-full flex items-center justify-between text-left">
          <span>
            <span className={sectionTitle}>подсказка</span>
            <span className="block text-lg text-zinc-100 mt-1">Как разложить бюджет</span>
          </span>
          <span className={`text-zinc-500 transition ${showHint ? 'rotate-180' : ''}`}>⌄</span>
        </button>
        {showHint && <BudgetHint ctx={ctx} onApplied={() => setShowHint(false)} />}
      </section>

      {/* Статьи */}
      <section className={`${cardCls} p-4 md:p-6 space-y-4`}>
        <div className="flex items-center justify-between px-2">
          <div>
            <div className={sectionTitle}>наш бюджет</div>
            <p className="text-xs text-zinc-500 mt-1">Впишите, сколько готовы потратить на каждую статью. Суммы ваши, цены везде разные.</p>
          </div>
        </div>
        <ul className="divide-y divide-zinc-800/70">
          {items.map((item) => (
            <BudgetRow key={item.id} ctx={ctx} item={item} spent={spentMap[item.id] || 0} />
          ))}
          {spentMap['none'] ? (
            <li className="px-2 py-3 flex justify-between text-sm">
              <span className="text-zinc-400">Без статьи</span>
              <span className="text-zinc-300">потрачено {euro(spentMap['none'])}</span>
            </li>
          ) : null}
        </ul>
        <AddItem ctx={ctx} />
      </section>

      {/* Расходы */}
      <section className={`${cardCls} p-4 md:p-6 space-y-4`}>
        <div className={`${sectionTitle} px-2`}>расходы</div>
        <AddExpense ctx={ctx} />
        {orders.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs text-zinc-500 px-2">Заказы на AZUKITA (считаются сами, когда оплачены или выполнены):</div>
            <ul className="divide-y divide-zinc-800/70">
              {orders.map((o) => (
                <li key={o.member.id} className="px-2 py-3 flex items-center justify-between gap-4 text-sm">
                  <span className="text-zinc-200">
                    {o.member.label}
                    {o.request.specialist_name ? `: ${o.request.specialist_name}` : ''}
                    <span className="block text-[11px] text-amber-300/80">заказ на сайте</span>
                  </span>
                  <span className="text-zinc-100 whitespace-nowrap">{euro(o.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {expenses.length === 0 && orders.length === 0 ? (
          <p className="text-sm text-zinc-500 px-2">Расходов пока нет.</p>
        ) : (
          <ul className="divide-y divide-zinc-800/70">
            {expenses.map((x) => (
              <ExpenseRow key={x.id} ctx={ctx} expense={x} />
            ))}
          </ul>
        )}
      </section>

      {/* Советы */}
      <section className={`${cardCls} p-6 md:p-8 space-y-4`}>
        <div className={sectionTitle}>советы по бюджету</div>
        <ol className="grid md:grid-cols-2 gap-4">
          {BUDGET_TIPS.map((t, i) => (
            <li key={i} className="flex gap-3 text-sm text-zinc-400 leading-relaxed">
              <span className="text-amber-300/70 font-light text-lg leading-none">{String(i + 1).padStart(2, '0')}</span>
              <span>{t}</span>
            </li>
          ))}
        </ol>
        {occ.id !== 'wedding' && <p className="text-xs text-zinc-600">Доли в подсказке примерные и подобраны для повода «{occ.label}».</p>}
      </section>
    </div>
  )
}

function Stat({ label, value, note, warn, action }: { label: string; value: string; note?: string; warn?: boolean; action?: React.ReactNode }) {
  return (
    <div className={`${cardCls} p-5 space-y-1`}>
      <div className="text-[10px] uppercase tracking-widest text-zinc-500">{label}</div>
      <div className={`text-xl md:text-2xl font-light ${warn ? 'text-red-400' : 'text-zinc-100'}`}>{value}</div>
      {note && <div className={`text-[11px] ${warn ? 'text-red-400/80' : 'text-zinc-500'}`}>{note}</div>}
      {action}
    </div>
  )
}

function TotalEditor({ ctx }: { ctx: PlannerCtx }) {
  const [edit, setEdit] = useState(false)
  const [value, setValue] = useState(String(ctx.project.budget_total || ''))
  const save = async () => {
    const num = value ? Number(value.replace(',', '.')) : null
    if (num !== null && (!Number.isFinite(num) || num < 0)) return
    const { data, error } = await ctx.supabase.from('planner_projects').update({ budget_total: num }).eq('id', ctx.project.id).select().single()
    if (error || !data) return ctx.fail(error)
    setEdit(false)
    ctx.saveProject(data as PlannerProject)
  }
  if (!edit)
    return (
      <button type="button" onClick={() => setEdit(true)} className="text-[11px] text-amber-300 hover:text-amber-200">
        {ctx.project.budget_total ? 'изменить' : 'указать'}
      </button>
    )
  return (
    <div className="flex gap-2 pt-1">
      <input
        autoFocus
        type="number"
        inputMode="decimal"
        min={0}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50"
      />
      <button type="button" onClick={save} className="text-xs text-amber-300 px-2">
        ОК
      </button>
    </div>
  )
}

function BudgetHint({ ctx, onApplied }: { ctx: PlannerCtx; onApplied: () => void }) {
  const occ = getOccasion(ctx.project.occasion)
  const [total, setTotal] = useState(String(ctx.project.budget_total || ''))
  const [shares, setShares] = useState<Record<string, number>>(Object.fromEntries(occ.plan.budget.map((b) => [b.title, b.share])))
  const [saving, setSaving] = useState(false)
  const totalNum = Number(total.replace(',', '.')) || 0
  const sum = Object.values(shares).reduce((s, v) => s + v, 0)

  const apply = async () => {
    if (!totalNum) return
    setSaving(true)
    const updates: PlannerBudgetItem[] = []
    const inserts: Omit<PlannerBudgetItem, 'id'>[] = []
    let sort = Math.max(0, ...ctx.items.map((i) => i.sort)) + 1
    occ.plan.budget.forEach((b) => {
      const amount = Math.round((totalNum * (shares[b.title] || 0)) / 100)
      const existing = ctx.items.find((i) => i.title === b.title)
      if (existing) updates.push({ ...existing, planned: amount })
      else inserts.push({ project_id: ctx.project.id, title: b.title, category: b.cat || null, planned: amount, sort: sort++ })
    })
    const results = await Promise.all([
      ...updates.map((u) => ctx.supabase.from('planner_budget_items').update({ planned: u.planned }).eq('id', u.id)),
      inserts.length ? ctx.supabase.from('planner_budget_items').insert(inserts).select() : Promise.resolve({ data: [], error: null }),
      !ctx.project.budget_total
        ? ctx.supabase.from('planner_projects').update({ budget_total: totalNum }).eq('id', ctx.project.id).select().single()
        : Promise.resolve({ data: null, error: null }),
    ])
    setSaving(false)
    const err = results.find((r) => r.error)?.error
    if (err) return ctx.fail(err)
    const inserted = (results[results.length - 2].data || []) as PlannerBudgetItem[]
    const map = new Map(updates.map((u) => [u.id, u.planned]))
    ctx.setItems((list) => [...list.map((i) => (map.has(i.id) ? { ...i, planned: map.get(i.id)! } : i)), ...inserted.map((i) => ({ ...i, planned: Number(i.planned) }))])
    const proj = results[results.length - 1].data
    if (proj) ctx.saveProject(proj as PlannerProject)
    onApplied()
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-zinc-400 leading-relaxed">
        Впишите общую сумму, и мы предложим, какую долю отдать на каждую статью. Это только подсказка: доли можно менять, а после переноса
        вы правите суммы как хотите.
      </p>
      <label className="block max-w-xs">
        <span className={labelCls}>Общая сумма, €</span>
        <input type="number" inputMode="decimal" min={0} value={total} onChange={(e) => setTotal(e.target.value)} placeholder="Например, 20000" className={inputCls} />
      </label>
      <ul className="space-y-3">
        {occ.plan.budget.map((b) => (
          <li key={b.title} className="grid grid-cols-[1fr_auto] md:grid-cols-[14rem_1fr_6rem] items-center gap-x-4 gap-y-1">
            <span className="text-sm text-zinc-300">{b.title}</span>
            <span className="text-sm text-zinc-100 text-right md:order-3">{totalNum ? euro((totalNum * (shares[b.title] || 0)) / 100) : `${shares[b.title]}%`}</span>
            <span className="col-span-2 md:col-span-1 flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={60}
                value={shares[b.title] || 0}
                onChange={(e) => setShares((s) => ({ ...s, [b.title]: Number(e.target.value) }))}
                className="flex-1 accent-amber-500"
                aria-label={`Доля: ${b.title}`}
              />
              <span className="w-10 text-right text-xs text-zinc-500">{shares[b.title]}%</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className={sum === 100 ? 'text-zinc-500' : 'text-amber-300'}>Сумма долей: {sum}%{sum !== 100 ? ' (обычно 100%)' : ''}</span>
        <span className="text-zinc-600">Многие цены в Испании указаны без IVA 21%. Под организацию под ключ заложите ещё 10–15%.</span>
      </div>
      <button type="button" onClick={apply} disabled={!totalNum || saving} className={btnPrimary}>
        {saving ? 'Переносим...' : 'Перенести в мой бюджет'}
      </button>
      {ctx.items.some((i) => i.planned > 0) && <p className="text-xs text-zinc-500">Суммы в статьях с такими же названиями будут заменены.</p>}
    </div>
  )
}

function BudgetRow({ ctx, item, spent }: { ctx: PlannerCtx; item: PlannerBudgetItem; spent: number }) {
  const { project, team } = ctx
  const [value, setValue] = useState(item.planned ? String(item.planned) : '')
  const [title, setTitle] = useState(item.title)
  const left = item.planned - spent
  const role = item.category ? team.find((m) => m.category === item.category) : undefined

  const saveAmount = async () => {
    const num = value ? Number(value.replace(',', '.')) : 0
    if (!Number.isFinite(num) || num < 0 || num === item.planned) return
    ctx.setItems((list) => list.map((i) => (i.id === item.id ? { ...i, planned: num } : i)))
    const { error } = await ctx.supabase.from('planner_budget_items').update({ planned: num }).eq('id', item.id)
    if (error) ctx.fail(error)
  }
  const saveTitle = async () => {
    const t = title.trim()
    if (!t || t === item.title) return setTitle(item.title)
    ctx.setItems((list) => list.map((i) => (i.id === item.id ? { ...i, title: t } : i)))
    const { error } = await ctx.supabase.from('planner_budget_items').update({ title: t }).eq('id', item.id)
    if (error) ctx.fail(error)
  }
  const remove = async () => {
    if (!window.confirm(`Удалить статью «${item.title}»? Расходы останутся без статьи.`)) return
    ctx.setItems((list) => list.filter((i) => i.id !== item.id))
    ctx.setExpenses((list) => list.map((x) => (x.item_id === item.id ? { ...x, item_id: null } : x)))
    const { error } = await ctx.supabase.from('planner_budget_items').delete().eq('id', item.id)
    if (error) ctx.fail(error)
  }

  return (
    <li className="px-2 py-4 space-y-3">
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          maxLength={120}
          aria-label="Название статьи"
          className="flex-1 bg-transparent border-b border-transparent hover:border-zinc-800 focus:border-amber-500/50 focus:outline-none text-sm text-zinc-100 py-1"
        />
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">план</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onBlur={saveAmount}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              placeholder="0"
              className="w-28 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200 text-right focus:outline-none focus:border-amber-500/50"
            />
            <span className="text-zinc-500 text-sm">€</span>
          </label>
          <button type="button" onClick={remove} aria-label="Удалить статью" className="w-8 h-8 text-zinc-600 hover:text-red-300">
            <Icon name="x" className="az-ii" />
          </button>
        </div>
      </div>
      {(item.planned > 0 || spent > 0) && (
        <div className="space-y-1.5">
          <Bar value={item.planned ? spent / item.planned : spent > 0 ? 1 : 0} />
          <div className="flex justify-between text-[11px] text-zinc-500">
            <span>потрачено {euro(spent)}</span>
            <span className={left < 0 ? 'text-red-400' : ''}>{left < 0 ? `перерасход ${euro(-left)}` : `осталось ${euro(left)}`}</span>
          </div>
        </div>
      )}
      {item.category && (
        <div className="flex flex-wrap gap-2">
          <Link href={catalogHref(item.category)} className={btnGhost}>
            Найти специалиста
          </Link>
          <Link
            href={tenderHref({
              category: item.category,
              date: project.event_date,
              city: project.city,
              budget: item.planned || null,
              description: tenderDescription(project, role?.label || item.category),
            })}
            className={btnAmber}
          >
            <Icon name="bolt" className="az-ii" /> Тендер{item.planned ? ` на ${euro(item.planned)}` : ''}
          </Link>
        </div>
      )}
    </li>
  )
}

function AddItem({ ctx }: { ctx: PlannerCtx }) {
  const [title, setTitle] = useState('')
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const sort = Math.max(0, ...ctx.items.map((i) => i.sort)) + 1
    const { data, error } = await ctx.supabase
      .from('planner_budget_items')
      .insert({ project_id: ctx.project.id, title: title.trim(), planned: 0, sort })
      .select()
      .single()
    if (error || !data) return ctx.fail(error)
    ctx.setItems((list) => [...list, { ...(data as PlannerBudgetItem), planned: 0 }])
    setTitle('')
  }
  return (
    <form onSubmit={add} className="flex gap-2 px-2">
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Новая статья, например «Свадебные туфли»" className={inputCls} />
      <button type="submit" disabled={!title.trim()} className={btnAmber}>
        Добавить
      </button>
    </form>
  )
}

function AddExpense({ ctx }: { ctx: PlannerCtx }) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [itemId, setItemId] = useState('')
  const [date, setDate] = useState(isoToday())
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    const num = Number(amount.replace(',', '.'))
    if (!title.trim()) return setErr('Напишите, за что расход')
    if (!Number.isFinite(num) || num <= 0) return setErr('Укажите сумму')
    setSaving(true)
    const { data, error } = await ctx.supabase
      .from('planner_expenses')
      .insert({ project_id: ctx.project.id, item_id: itemId || null, title: title.trim(), amount: num, spent_on: date || isoToday() })
      .select()
      .single()
    setSaving(false)
    if (error || !data) return ctx.fail(error)
    ctx.setExpenses((list) => [{ ...(data as PlannerExpense), amount: num }, ...list])
    setTitle('')
    setAmount('')
  }

  return (
    <form onSubmit={add} className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 space-y-3">
      <div className="grid md:grid-cols-[1fr_8rem_12rem_10rem] gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="За что, например «Предоплата площадке»" className={inputCls} />
        <input type="number" inputMode="decimal" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Сумма €" className={inputCls} />
        <select value={itemId} onChange={(e) => setItemId(e.target.value)} className={inputCls} aria-label="Статья бюджета">
          <option value="">Без статьи</option>
          {ctx.items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.title}
            </option>
          ))}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} [color-scheme:dark]`} aria-label="Дата" />
      </div>
      <div className="flex items-center gap-4">
        <button type="submit" disabled={saving} className={btnAmber}>
          {saving ? 'Добавляем...' : '+ Добавить расход'}
        </button>
        {err && <span className="text-sm text-red-400">{err}</span>}
      </div>
    </form>
  )
}

function ExpenseRow({ ctx, expense }: { ctx: PlannerCtx; expense: PlannerExpense }) {
  const item = ctx.items.find((i) => i.id === expense.item_id)
  const remove = async () => {
    if (!window.confirm('Удалить расход?')) return
    ctx.setExpenses((list) => list.filter((x) => x.id !== expense.id))
    const { error } = await ctx.supabase.from('planner_expenses').delete().eq('id', expense.id)
    if (error) ctx.fail(error)
  }
  return (
    <li className="px-2 py-3 flex items-center gap-4 text-sm">
      <span className="flex-1 min-w-0">
        <span className="block text-zinc-200">{expense.title}</span>
        <span className="block text-[11px] text-zinc-500">
          {formatDay(expense.spent_on)}
          {item ? ` · ${item.title}` : ''}
        </span>
      </span>
      <span className="text-zinc-100 whitespace-nowrap">{euro(expense.amount)}</span>
      <button type="button" onClick={remove} aria-label="Удалить расход" className="w-8 h-8 text-zinc-600 hover:text-red-300">
        <Icon name="x" className="az-ii" />
      </button>
    </li>
  )
}
