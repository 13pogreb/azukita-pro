'use client'

import Link from 'next/link'
import { useState } from 'react'
import { getOccasion } from '@/lib/planner/templates'
import {
  catalogHref,
  currentStage,
  daysBetween,
  formatDay,
  isoToday,
  monthRange,
  plural,
  tenderDescription,
  tenderHref,
  type PlannerTask,
} from '@/lib/planner/core'
import type { PlannerCtx } from './types'
import { Bar, Check, btnAmber, btnGhost, cardCls, inputCls, sectionTitle } from './ui'

import { HIDDEN_SPECIALIST_CATEGORIES } from '@/lib/categories'
import Icon from '@/components/ui/Icon'

const LINK_LABELS: Record<string, string> = {
  '/digital': 'Конкурсы и игры в AZUKITA Digital →',
  '/prokonkurs': 'Конкурсы и игры в AZUKITA Digital →', // старые планы
  '/courses': 'Академия AZUKITA →',
  '/#turnkey': 'Организовать под ключ с AZUKITA →',
}

// В уже созданных планах подсказки могли сохраниться со ссылками на эти разделы — убираем такие предложения
const cleanHint = (hint: string) =>
  hint
    .replace(/[^.]*(ProKonkurs|«Обучение»)[^.]*\.\s*/g, '')
    .trim()

export default function PlanTab({ ctx }: { ctx: PlannerCtx }) {
  const { project, tasks } = ctx
  const occ = getOccasion(project.occasion)
  const stages = occ.plan.stages
  const current = currentStage(tasks, stages.length)
  const [open, setOpen] = useState<Record<number, boolean>>({ [current]: true })
  const [onlyOpen, setOnlyOpen] = useState(false)

  // Если до праздника мало времени, необязательные задачи подписываем «можно пропустить»
  const short = project.event_date ? daysBetween(project.plan_start, project.event_date) < (stages[0]?.from || 60) * 0.5 : false

  const done = tasks.filter((t) => t.done).length

  return (
    <div className="space-y-6">
      <section className={`${cardCls} p-6 flex flex-col md:flex-row md:items-center gap-5 justify-between`}>
        <div className="space-y-2 flex-1">
          <div className={sectionTitle}>
            этап {current} из {stages.length} · {stages[current - 1]?.title}
          </div>
          <div className="text-zinc-300 text-sm">
            Фокус этапа: <span className="text-amber-100">{stages[current - 1]?.focus}</span>
          </div>
          <Bar value={tasks.length ? done / tasks.length : 0} />
          <div className="text-xs text-zinc-500">
            Выполнено {done} из {tasks.length} задач
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setOnlyOpen((v) => !v)} className={onlyOpen ? btnAmber : btnGhost}>
            {onlyOpen ? 'Показать все' : 'Только невыполненные'}
          </button>
          <button
            type="button"
            onClick={() => setOpen(Object.fromEntries(stages.map((_, i) => [i + 1, true])))}
            className={btnGhost}
          >
            Раскрыть все
          </button>
        </div>
      </section>

      {/* Лента этапов */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
        {stages.map((s, i) => {
          const n = i + 1
          const list = tasks.filter((t) => t.stage === n)
          const complete = list.length > 0 && list.every((t) => t.done)
          return (
            <button
              key={n}
              type="button"
              onClick={() => {
                setOpen((o) => ({ ...o, [n]: true }))
                document.getElementById(`stage-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
              className={`shrink-0 px-4 py-2 rounded-full border text-xs transition ${
                n === current
                  ? 'border-amber-500 text-amber-100 bg-amber-500/10'
                  : complete
                    ? 'border-zinc-800 text-zinc-500 line-through'
                    : 'border-zinc-800 text-zinc-400 hover:border-amber-500/40'
              }`}
            >
              {n === stages.length ? '♥ ' : ''}
              {s.title.toLowerCase()}
            </button>
          )
        })}
      </div>

      <div className="space-y-4">
        {stages.map((s, i) => {
          const n = i + 1
          const list = tasks.filter((t) => t.stage === n)
          const stageDone = list.filter((t) => t.done).length
          const pct = list.length ? Math.round((stageDone / list.length) * 100) : 0
          const isOpen = !!open[n]
          const visible = onlyOpen ? list.filter((t) => !t.done) : list
          return (
            <section key={n} id={`stage-${n}`} className={`${cardCls} scroll-mt-6 ${n === current ? 'border-amber-500/30' : ''}`}>
              <button
                type="button"
                onClick={() => setOpen((o) => ({ ...o, [n]: !o[n] }))}
                className="w-full flex items-center gap-4 p-5 md:p-6 text-left"
              >
                <span className="text-xs text-zinc-500 w-8 shrink-0">
                  {n}/{stages.length}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-zinc-100">{s.title}</span>
                  <span className="block text-xs text-zinc-500 mt-0.5">
                    {monthRange(list.map((t) => t.due_date))} · {list.length} {plural(list.length, 'задача', 'задачи', 'задач')}
                  </span>
                </span>
                <span className={`text-sm ${pct === 100 ? 'text-emerald-300' : pct > 0 ? 'text-amber-200' : 'text-zinc-500'}`}>{pct}%</span>
                <span className={`text-zinc-500 transition ${isOpen ? 'rotate-180' : ''}`}>⌄</span>
              </button>
              {isOpen && (
                <div className="px-3 md:px-6 pb-5">
                  {visible.length === 0 ? (
                    <p className="text-sm text-zinc-500 px-2 py-3">Все задачи этапа выполнены <Icon name="spark" className="az-ii" /></p>
                  ) : (
                    <ul className="divide-y divide-zinc-800/70">
                      {visible.map((t) => (
                        <TaskRow key={t.id} ctx={ctx} task={t} short={short} />
                      ))}
                    </ul>
                  )}
                  <AddTask ctx={ctx} stage={n} />
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

function TaskRow({ ctx, task, short }: { ctx: PlannerCtx; task: PlannerTask; short: boolean }) {
  const { project, team, items } = ctx
  const [expanded, setExpanded] = useState(false)
  const today = isoToday()
  const overdue = !task.done && task.due_date && task.due_date < today
  const role = task.category ? team.find((m) => m.category === task.category) : undefined
  const budgetItem = task.category ? items.find((i) => i.category === task.category) : undefined
  const hasExtra = !!(task.hint || task.category || task.link || task.is_custom)

  const remove = async () => {
    if (!window.confirm('Удалить задачу?')) return
    ctx.setTasks((list) => list.filter((t) => t.id !== task.id))
    const { error } = await ctx.supabase.from('planner_tasks').delete().eq('id', task.id)
    if (error) ctx.fail(error)
  }

  return (
    <li className="py-3 px-2">
      <div className="flex items-start gap-3">
        <div className="pt-0.5">
          <Check done={task.done} onClick={() => ctx.toggleTask(task)} />
        </div>
        <button type="button" onClick={() => hasExtra && setExpanded((v) => !v)} className="flex-1 min-w-0 text-left">
          <span className={`block text-sm ${task.done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>{task.title}</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px]">
            {task.due_date && <span className={overdue ? 'text-red-400' : 'text-zinc-500'}>{formatDay(task.due_date, false)}</span>}
            {task.auto_key && <span className="text-zinc-600">из данных проекта</span>}
            {task.optional && <span className="text-zinc-500">{short ? 'можно пропустить' : 'по желанию'}</span>}
            {task.category && !task.done && <span className="text-amber-300/80">специалист на AZUKITA</span>}
            {task.is_custom && <span className="text-zinc-600">ваша задача</span>}
          </span>
        </button>
        {hasExtra && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label="Подробнее"
            className={`text-zinc-500 hover:text-zinc-300 w-8 h-8 shrink-0 transition ${expanded ? 'rotate-180' : ''}`}
          >
            ⌄
          </button>
        )}
      </div>
      {expanded && (
        <div className="ml-9 mt-3 space-y-3">
          {task.hint && cleanHint(task.hint) && <p className="text-sm text-zinc-400 leading-relaxed">{cleanHint(task.hint)}</p>}
          {task.auto_key && !task.done && (
            <button type="button" onClick={ctx.openSettings} className={btnGhost}>
              Заполнить в настройках праздника
            </button>
          )}
          <div className="flex flex-wrap gap-2">
            {task.category && HIDDEN_SPECIALIST_CATEGORIES.includes(task.category) ? (
              <Link href="/organizatsiya-prazdnikov" className={btnAmber}>
                Организовать под ключ с AZUKITA →
              </Link>
            ) : task.category ? (
              <>
                <Link href={catalogHref(task.category)} className={btnAmber}>
                  Смотреть специалистов
                </Link>
                <Link
                  href={tenderHref({
                    category: task.category,
                    date: project.event_date,
                    city: project.city,
                    budget: budgetItem?.planned || null,
                    description: tenderDescription(project, role?.label || task.category),
                  })}
                  className={btnAmber}
                >
                  <Icon name="bolt" className="az-ii" /> Быстрый тендер
                </Link>
              </>
            ) : null}
            {task.link && LINK_LABELS[task.link] && (
              <Link href={task.link} className={btnAmber}>
                {LINK_LABELS[task.link]}
              </Link>
            )}
            {(task.is_custom || task.optional) && (
              <button type="button" onClick={remove} className="px-4 py-2 rounded-full text-[11px] uppercase tracking-wider text-zinc-500 hover:text-red-300">
                Удалить
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

function AddTask({ ctx, stage }: { ctx: PlannerCtx; stage: number }) {
  const [show, setShow] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    const sort = Math.max(0, ...ctx.tasks.filter((t) => t.stage === stage).map((t) => t.sort)) + 1
    const { data, error } = await ctx.supabase
      .from('planner_tasks')
      .insert({ project_id: ctx.project.id, stage, title: title.trim(), due_date: date || null, is_custom: true, sort })
      .select()
      .single()
    setSaving(false)
    if (error || !data) return ctx.fail(error)
    ctx.setTasks((list) => [...list, data as PlannerTask])
    setTitle('')
    setDate('')
    setShow(false)
  }

  if (!show)
    return (
      <button type="button" onClick={() => setShow(true)} className="mt-2 ml-2 text-xs text-amber-300 hover:text-amber-200">
        + добавить задачу
      </button>
    )
  return (
    <form onSubmit={save} className="mt-3 flex flex-col md:flex-row gap-2">
      <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Новая задача" className={inputCls} />
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} md:w-48 [color-scheme:dark]`} />
      <div className="flex gap-2">
        <button type="submit" disabled={saving || !title.trim()} className={btnAmber}>
          Добавить
        </button>
        <button type="button" onClick={() => setShow(false)} className={btnGhost}>
          Отмена
        </button>
      </div>
    </form>
  )
}
