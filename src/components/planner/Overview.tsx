'use client'

import Link from 'next/link'
import { useState } from 'react'
import { PLANNER_TIPS, getOccasion } from '@/lib/planner/templates'
import {
  catalogHref,
  currentStage,
  daysBetween,
  euro,
  formatDay,
  isoToday,
  plural,
  tipOfDay,
  type PlannerTask,
} from '@/lib/planner/core'
import type { PlannerCtx } from './types'
import { Bar, Check, Ring, btnAmber, btnGhost, cardCls, sectionTitle } from './ui'
import { spentByItem } from './BudgetTab'
import Icon from '@/components/ui/Icon'

export default function Overview({ ctx }: { ctx: PlannerCtx }) {
  const { project, tasks, items, expenses, team, requests, goTab, openSettings } = ctx
  const occ = getOccasion(project.occasion)
  const today = isoToday()
  const stages = occ.plan.stages
  const stage = currentStage(tasks, stages.length)
  const doneCount = tasks.filter((t) => t.done).length
  const stageTasks = tasks.filter((t) => t.stage === stage)
  const stageDone = stageTasks.filter((t) => t.done).length

  const daysLeft = project.event_date ? daysBetween(today, project.event_date) : null
  const upcoming = tasks
    .filter((t) => !t.done)
    .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.stage - b.stage || a.sort - b.sort)
    .slice(0, 5)

  // Первые шаги
  const steps = [
    { done: tasks.some((t) => t.done && !t.auto_key), label: 'Выполните первую задачу в плане', tag: 'план', tab: 'plan' as const },
    { done: expenses.length > 0, label: 'Добавьте первый расход в бюджет', tag: 'бюджет', tab: 'budget' as const },
    {
      done: team.some((m) => m.status === 'site' || m.status === 'own'),
      label: 'Выберите первого специалиста в команду',
      tag: 'команда',
      tab: 'team' as const,
    },
  ]
  const stepsDone = steps.filter((s) => s.done).length

  // Бюджет
  const planned = items.reduce((s, i) => s + i.planned, 0)
  const spentMap = spentByItem(items, expenses, team, requests)
  const spent = Object.values(spentMap).reduce((s, v) => s + v, 0)
  const total = project.budget_total || planned

  // Команда
  const needed = team.filter((m) => m.status !== 'off')
  const chosen = needed.filter((m) => m.status === 'site' || m.status === 'own')
  const missing = needed.filter((m) => m.status === 'searching').slice(0, 4)

  const tip = tipOfDay(PLANNER_TIPS)
  const [tipIndex, setTipIndex] = useState(tip.index)

  return (
    <div className="space-y-6">
      <div>
        <div className={sectionTitle}>
          {occ.emoji} {project.occasion === 'other' && project.occasion_custom ? project.occasion_custom : occ.label}
        </div>
        <h2 className="text-2xl md:text-4xl font-light text-zinc-100 mt-2">
          {project.title} <span className="text-zinc-500">· добро пожаловать!</span>
        </h2>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* С чего начать */}
        {stepsDone < 3 ? (
          <section className="lg:col-span-2 rounded-3xl border border-amber-500/20 bg-gradient-to-br from-amber-500/10 via-zinc-900/60 to-zinc-900/40 p-6 md:p-8 grid md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className={sectionTitle}>с чего начать</div>
              <h3 className="text-2xl md:text-3xl font-light text-amber-100">Ближайшие шаги</h3>
              <p className="text-sm text-zinc-400">Выполните первые 3 действия, чтобы настроить проект.</p>
              <div className="flex items-center gap-3 pt-2">
                <div className="flex gap-1.5">
                  {steps.map((s, i) => (
                    <span key={i} className={`h-1.5 w-8 rounded-full ${s.done ? 'bg-amber-500' : 'bg-zinc-700'}`} />
                  ))}
                </div>
                <span className="text-xs text-zinc-400">{stepsDone} из 3 готово</span>
              </div>
            </div>
            <div className="space-y-2.5">
              {steps.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => goTab(s.tab)}
                  className={`w-full text-left flex items-center gap-4 rounded-2xl border px-4 py-3.5 transition ${
                    s.done ? 'border-zinc-800 bg-zinc-950/40 opacity-60' : 'border-zinc-700/80 bg-zinc-950/60 hover:border-amber-500/50'
                  }`}
                >
                  <span
                    className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-sm ${
                      s.done ? 'bg-amber-500 text-zinc-950' : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {s.done ? '✓' : i + 1}
                  </span>
                  <span className="flex-1">
                    <span className="block text-[10px] uppercase tracking-widest text-zinc-500">
                      шаг {i + 1} · {s.tag}
                    </span>
                    <span className={`block text-sm ${s.done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>{s.label}</span>
                  </span>
                  {!s.done && <span className="text-amber-300">→</span>}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section className={`lg:col-span-2 ${cardCls} p-6 md:p-8 space-y-4`}>
            <div className={sectionTitle}>ближайшие задачи</div>
            <UpcomingList ctx={ctx} list={upcoming} />
          </section>
        )}

        {/* Обратный отсчёт */}
        <section className={`${cardCls} p-6 flex flex-col items-center justify-center text-center gap-3`}>
          <div className="text-lg text-zinc-300">{occ.until}</div>
          {daysLeft !== null ? (
            <>
              <Ring value={Math.min(1, Math.max(0.03, 1 - daysLeft / Math.max(1, daysBetween(project.plan_start, project.event_date!))))}>
                <span className="text-5xl font-light text-amber-100">{Math.max(0, daysLeft)}</span>
                <span className="text-[11px] uppercase tracking-widest text-zinc-500">{plural(Math.max(0, daysLeft), 'день', 'дня', 'дней')}</span>
              </Ring>
              <div className="text-zinc-400">{daysLeft >= 0 ? `до ${formatDay(project.event_date, false)}` : 'праздник прошёл'}</div>
            </>
          ) : (
            <>
              <div className="text-sm text-zinc-500">Дата ещё не выбрана{project.date_note ? ` (${project.date_note})` : ''}</div>
              <button type="button" onClick={openSettings} className={btnAmber}>
                Указать дату
              </button>
            </>
          )}
        </section>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Прогресс */}
        <section className={`${cardCls} p-6 space-y-4`}>
          <div className={sectionTitle}>прогресс подготовки</div>
          <div className="flex items-center gap-5">
            <Ring value={tasks.length ? doneCount / tasks.length : 0} size={96} stroke={7}>
              <span className="text-[9px] uppercase tracking-widest text-zinc-500">этап</span>
              <span className="text-xl text-amber-100">
                {stage}/{stages.length}
              </span>
            </Ring>
            <div className="space-y-1">
              <div className="text-zinc-100">{stages[stage - 1]?.title}</div>
              <div className="text-xs text-zinc-500">{stages[stage - 1]?.focus}</div>
              <div className="text-xs text-zinc-400 pt-1">
                {stageDone} из {stageTasks.length} задач этапа
              </div>
            </div>
          </div>
          <Bar value={tasks.length ? doneCount / tasks.length : 0} />
          <div className="flex justify-between text-xs text-zinc-500">
            <span>
              Всего выполнено {doneCount} из {tasks.length}
            </span>
            <button type="button" onClick={() => goTab('plan')} className="text-amber-300 hover:text-amber-200">
              весь план →
            </button>
          </div>
        </section>

        {/* Совет дня */}
        <section className={`${cardCls} p-6 flex flex-col gap-4`}>
          <div className="flex items-center justify-between">
            <div className={sectionTitle}>совет дня</div>
            <div className="flex items-center gap-1 text-xs text-zinc-500">
              <button
                type="button"
                aria-label="Предыдущий совет"
                onClick={() => setTipIndex((i) => (i - 1 + PLANNER_TIPS.length) % PLANNER_TIPS.length)}
                className="w-8 h-8 rounded-full hover:bg-zinc-800"
              >
                ‹
              </button>
              <span>
                {tipIndex + 1}/{PLANNER_TIPS.length}
              </span>
              <button
                type="button"
                aria-label="Следующий совет"
                onClick={() => setTipIndex((i) => (i + 1) % PLANNER_TIPS.length)}
                className="w-8 h-8 rounded-full hover:bg-zinc-800"
              >
                ›
              </button>
            </div>
          </div>
          <p className="text-lg font-light leading-relaxed text-amber-50/90 flex-1">{PLANNER_TIPS[tipIndex]}</p>
        </section>

        {/* Бюджет */}
        <section className={`${cardCls} p-6 space-y-3`}>
          <div className="flex items-center justify-between">
            <div className={sectionTitle}>бюджет</div>
            <button type="button" onClick={() => goTab('budget')} className="text-xs text-amber-300 hover:text-amber-200">
              открыть →
            </button>
          </div>
          {total > 0 ? (
            <>
              <div className="text-3xl font-light text-zinc-100">{euro(total)}</div>
              <Bar value={total ? spent / total : 0} />
              <div className="flex justify-between text-xs text-zinc-500">
                <span>потрачено {euro(spent)}</span>
                <span className={total - spent < 0 ? 'text-red-400' : 'text-zinc-300'}>осталось {euro(total - spent)}</span>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-zinc-500">Бюджет ещё не указан.</p>
              <button type="button" onClick={() => goTab('budget')} className={btnAmber}>
                Заполнить бюджет
              </button>
            </>
          )}
        </section>

        {/* Команда */}
        <section className={`${cardCls} p-6 space-y-3 md:col-span-2 lg:col-span-2`}>
          <div className="flex items-center justify-between">
            <div className={sectionTitle}>команда</div>
            <button type="button" onClick={() => goTab('team')} className="text-xs text-amber-300 hover:text-amber-200">
              вся команда →
            </button>
          </div>
          <div className="text-zinc-300">
            Выбрано <span className="text-amber-100">{chosen.length}</span> из {needed.length}
          </div>
          {chosen.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {chosen.map((m) => {
                const r = requests.find((x) => x.id === m.request_id)
                return (
                  <span key={m.id} className="px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100">
                    <Icon name="check" className="az-ii" /> {m.label}
                    {r?.specialist_name ? `: ${r.specialist_name}` : m.contact_name ? `: ${m.contact_name}` : ''}
                  </span>
                )
              })}
            </div>
          )}
          {missing.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-xs text-zinc-500">Ещё ищем:</div>
              <div className="flex flex-wrap gap-2">
                {missing.map((m) =>
                  m.category ? (
                    <Link key={m.id} href={catalogHref(m.category)} className={btnGhost}>
                      {m.label} · найти
                    </Link>
                  ) : (
                    <button key={m.id} type="button" onClick={() => goTab('team')} className={btnGhost}>
                      {m.label}
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </section>

        {/* Карточка праздника */}
        <section className={`${cardCls} p-6 space-y-3`}>
          <div className="flex items-center justify-between">
            <div className={sectionTitle}>о празднике</div>
            <button type="button" onClick={openSettings} className="text-xs text-amber-300 hover:text-amber-200">
              изменить
            </button>
          </div>
          <div className="text-xl text-zinc-100">{project.title}</div>
          <dl className="text-sm space-y-1.5">
            <Row label="Дата" value={project.event_date ? formatDay(project.event_date) : project.date_note || 'не выбрана'} />
            <Row label="Город" value={project.city || 'не указан'} />
            <Row label="Гостей" value={project.guests_count ? String(project.guests_count) : 'не указано'} />
            <Row label="Начали подготовку" value={formatDay(project.plan_start)} />
          </dl>
        </section>
      </div>

      {stepsDone < 3 && upcoming.length > 0 && (
        <section className={`${cardCls} p-6 md:p-8 space-y-4`}>
          <div className={sectionTitle}>ближайшие задачи</div>
          <UpcomingList ctx={ctx} list={upcoming} />
        </section>
      )}

      <p className="text-xs text-zinc-600 text-center">
        Чем больше команды вы соберёте на AZUKITA, тем больше расходов планер посчитает сам: выполненные заказы попадают в бюджет
        автоматически.
      </p>
    </div>
  )
}

function UpcomingList({ ctx, list }: { ctx: PlannerCtx; list: PlannerTask[] }) {
  const today = isoToday()
  if (!list.length) return <p className="text-sm text-zinc-500">Все задачи выполнены <Icon name="spark" className="az-ii" /></p>
  return (
    <ul className="divide-y divide-zinc-800/80">
      {list.map((t) => {
        const overdue = t.due_date && t.due_date < today
        return (
          <li key={t.id} className="flex items-center gap-4 py-3">
            <Check done={t.done} onClick={() => ctx.toggleTask(t)} />
            <span className="flex-1 text-sm text-zinc-200">{t.title}</span>
            {t.due_date && (
              <span className={`text-xs whitespace-nowrap ${overdue ? 'text-red-400' : 'text-zinc-500'}`}>{formatDay(t.due_date, false)}</span>
            )}
          </li>
        )
      })}
      <li className="pt-3">
        <button type="button" onClick={() => ctx.goTab('plan')} className="text-xs text-amber-300 hover:text-amber-200">
          все задачи →
        </button>
      </li>
    </ul>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-zinc-200 text-right">{value}</dd>
    </div>
  )
}
