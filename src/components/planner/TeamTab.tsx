'use client'

import Link from 'next/link'
import { useState } from 'react'
import { HIDDEN_SPECIALIST_CATEGORIES, parseCategories } from '@/lib/categories'
import { statusLabel } from '@/lib/requestStatus'
import {
  catalogHref,
  euro,
  formatDay,
  requestPrice,
  tenderDescription,
  tenderHref,
  type PlannerRequest,
  type PlannerTeamMember,
  type TeamStatus,
} from '@/lib/planner/core'
import type { PlannerCtx } from './types'
import { btnAmber, btnGhost, cardCls, inputCls, sectionTitle } from './ui'
import Icon from '@/components/ui/Icon'

const STATUS_LABELS: Record<TeamStatus, string> = {
  searching: 'Ищем',
  site: 'Выбрали на AZUKITA',
  own: 'Свой подрядчик',
  off: 'Не нужен',
}

const CLOSED = ['cancelled', 'rejected']

export default function TeamTab({ ctx }: { ctx: PlannerCtx }) {
  const { team } = ctx
  const active = team.filter((m) => m.status !== 'off')
  const off = team.filter((m) => m.status === 'off')
  const chosen = active.filter((m) => m.status === 'site' || m.status === 'own').length

  return (
    <div className="space-y-6">
      <section className={`${cardCls} p-6 flex flex-col md:flex-row md:items-center justify-between gap-4`}>
        <div>
          <div className={sectionTitle}>команда</div>
          <div className="text-2xl font-light text-zinc-100 mt-1">
            Выбрано {chosen} из {active.length}
          </div>
          <p className="text-sm text-zinc-500 mt-1">
            Выбирайте специалистов в каталоге AZUKITA или объявите быстрый тендер: дата, город и бюджет подставятся сами.
          </p>
        </div>
        <Link href="/#catalog" className={btnAmber}>
          Весь каталог
        </Link>
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        {active.map((m) => (
          <RoleCard key={m.id} ctx={ctx} member={m} />
        ))}
      </div>

      {off.length > 0 && (
        <section className="space-y-3">
          <div className={sectionTitle}>не нужны</div>
          <div className="flex flex-wrap gap-2">
            {off.map((m) => (
              <button key={m.id} type="button" onClick={() => updateMember(ctx, m, { status: 'searching' })} className={btnGhost}>
                + {m.label}
              </button>
            ))}
          </div>
        </section>
      )}

      <AddRole ctx={ctx} />
    </div>
  )
}

async function updateMember(ctx: PlannerCtx, m: PlannerTeamMember, patch: Partial<PlannerTeamMember>) {
  ctx.setTeam((list) => list.map((x) => (x.id === m.id ? { ...x, ...patch } : x)))
  const { error } = await ctx.supabase.from('planner_team').update(patch).eq('id', m.id)
  if (error) {
    ctx.setTeam((list) => list.map((x) => (x.id === m.id ? m : x)))
    ctx.fail(error)
    return
  }
  // Выбрали специалиста — закрываем задачу «Выбрать …» этой категории
  if ((patch.status === 'site' || patch.status === 'own') && m.category) {
    const task = ctx.tasks.find((t) => !t.done && t.category === m.category && /^Выбрать/.test(t.title))
    if (task) ctx.toggleTask(task)
  }
}

function RoleCard({ ctx, member }: { ctx: PlannerCtx; member: PlannerTeamMember }) {
  const { project, requests, items } = ctx
  const request = requests.find((r) => r.id === member.request_id)
  const budgetItem = member.category ? items.find((i) => i.category === member.category) : undefined
  const [picking, setPicking] = useState(false)

  // Заявки клиента, подходящие этой роли (по категории специалиста)
  const matching = requests.filter(
    (r) => !CLOSED.includes(r.status) && !!member.category && parseCategories(r.specialist_category).includes(member.category)
  )
  const usedIds = new Set(ctx.team.filter((t) => t.id !== member.id && t.request_id).map((t) => t.request_id))
  const candidates = (picking ? requests.filter((r) => !CLOSED.includes(r.status)) : matching).filter((r) => !usedIds.has(r.id))

  const choose = (r: PlannerRequest) => {
    setPicking(false)
    updateMember(ctx, member, { status: 'site', request_id: r.id, price: requestPrice(r) || null })
  }

  const setStatus = (status: TeamStatus) => {
    const patch: Partial<PlannerTeamMember> = { status }
    if (status !== 'site') patch.request_id = null
    updateMember(ctx, member, patch)
  }

  return (
    <section className={`${cardCls} p-5 space-y-4 ${member.status === 'site' ? 'border-amber-500/30' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-zinc-100">{member.label}</div>
          <div
            className={`text-[11px] uppercase tracking-widest mt-1 ${
              member.status === 'site' ? 'text-amber-300' : member.status === 'own' ? 'text-emerald-300' : 'text-zinc-500'
            }`}
          >
            {member.status === 'site' || member.status === 'own' ? '✓ ' : ''}
            {STATUS_LABELS[member.status]}
          </div>
        </div>
        <select
          value={member.status}
          onChange={(e) => setStatus(e.target.value as TeamStatus)}
          aria-label="Статус роли"
          className="bg-zinc-950 border border-zinc-800 rounded-full px-3 py-1.5 text-[11px] text-zinc-300 focus:outline-none focus:border-amber-500/50"
        >
          <option value="searching">Ищем</option>
          <option value="site" disabled={!member.request_id && candidates.length === 0}>
            Выбрали на AZUKITA
          </option>
          <option value="own">Свой подрядчик</option>
          <option value="off">Не нужен</option>
        </select>
      </div>

      {member.status === 'site' && request && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 space-y-2 text-sm">
          <Link href={`/specialist/${request.specialist_id}`} className="text-amber-100 hover:text-amber-200">
            {request.specialist_name || 'Специалист'} →
          </Link>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
            <span>Заявка: {statusLabel(request.status)}</span>
            {request.event_date && <span>{formatDay(request.event_date)}</span>}
            {requestPrice(request) > 0 && <span>{euro(requestPrice(request))}</span>}
          </div>
          <Link href="/dashboard" className="inline-block text-xs text-amber-300 hover:text-amber-200">
            Чат и заявка в кабинете →
          </Link>
        </div>
      )}

      {member.status === 'own' && <OwnContractor ctx={ctx} member={member} />}

      {(member.status === 'searching' || (member.status === 'site' && !request)) && (
        <div className="space-y-3">
          {member.role_key === 'organizer' || (member.category && HIDDEN_SPECIALIST_CATEGORIES.includes(member.category)) ? (
            <div className="space-y-2.5">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Организацией мероприятий под ключ занимается команда AZUKITA: концепция, смета, площадка, команда и координация.
              </p>
              <Link href="/organizatsiya-prazdnikov" className={btnAmber}>
                Организовать под ключ с AZUKITA →
              </Link>
            </div>
          ) : member.category ? (
            <div className="flex flex-wrap gap-2">
              <Link href={catalogHref(member.category)} className={btnAmber}>
                Смотреть специалистов
              </Link>
              <Link
                href={tenderHref({
                  category: member.category,
                  date: project.event_date,
                  city: project.city,
                  budget: budgetItem?.planned || null,
                  description: tenderDescription(project, member.label),
                })}
                className={btnAmber}
              >
                <Icon name="bolt" className="az-ii" /> Быстрый тендер
              </Link>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">
              Таких специалистов пока нет в каталоге AZUKITA. Впишите своего подрядчика, чтобы все контакты были в одном месте.
            </p>
          )}

          {candidates.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs text-zinc-500">{picking ? 'Все ваши заявки:' : 'Ваши заявки на сайте, которые подходят:'}</div>
              <ul className="space-y-2">
                {candidates.slice(0, 5).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/50 px-4 py-2.5">
                    <span className="text-sm text-zinc-200 min-w-0">
                      {r.specialist_name || 'Специалист'}
                      <span className="block text-[11px] text-zinc-500">
                        {statusLabel(r.status)}
                        {requestPrice(r) ? ` · ${euro(requestPrice(r))}` : ''}
                      </span>
                    </span>
                    <button type="button" onClick={() => choose(r)} className="shrink-0 text-xs text-amber-300 hover:text-amber-200">
                      Выбрать
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!picking && requests.some((r) => !CLOSED.includes(r.status) && !usedIds.has(r.id)) && matching.length !== requests.length && (
            <button type="button" onClick={() => setPicking(true)} className="text-xs text-zinc-500 hover:text-zinc-300">
              Выбрать из всех моих заявок
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function OwnContractor({ ctx, member }: { ctx: PlannerCtx; member: PlannerTeamMember }) {
  const [name, setName] = useState(member.contact_name || '')
  const [phone, setPhone] = useState(member.contact_phone || '')
  const [price, setPrice] = useState(member.price ? String(member.price) : '')
  const save = () => {
    const p = price ? Number(price.replace(',', '.')) : null
    const patch: Partial<PlannerTeamMember> = {
      contact_name: name.trim() || null,
      contact_phone: phone.trim() || null,
      price: p !== null && Number.isFinite(p) && p >= 0 ? p : null,
    }
    if (patch.contact_name === member.contact_name && patch.contact_phone === member.contact_phone && patch.price === member.price) return
    updateMember(ctx, member, patch)
  }
  return (
    <div className="grid grid-cols-2 gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} onBlur={save} maxLength={120} placeholder="Имя или компания" className={`${inputCls} col-span-2`} />
      <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={save} maxLength={60} placeholder="Телефон" className={inputCls} />
      <input type="number" inputMode="decimal" min={0} value={price} onChange={(e) => setPrice(e.target.value)} onBlur={save} placeholder="Цена €" className={inputCls} />
    </div>
  )
}

function AddRole({ ctx }: { ctx: PlannerCtx }) {
  const [label, setLabel] = useState('')
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const l = label.trim()
    if (!l) return
    const sort = Math.max(0, ...ctx.team.map((m) => m.sort)) + 1
    const { data, error } = await ctx.supabase
      .from('planner_team')
      .insert({ project_id: ctx.project.id, role_key: `custom-${Date.now()}`, label: l, status: 'searching', sort })
      .select()
      .single()
    if (error || !data) return ctx.fail(error)
    ctx.setTeam((list) => [...list, data as PlannerTeamMember])
    setLabel('')
  }
  return (
    <form onSubmit={add} className="flex gap-2">
      <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Добавить роль, например «Ведущий второго дня»" className={inputCls} />
      <button type="submit" disabled={!label.trim()} className={btnAmber}>
        Добавить
      </button>
    </form>
  )
}
