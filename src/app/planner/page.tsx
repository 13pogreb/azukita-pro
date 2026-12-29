'use client'

import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Footer from '@/components/Footer'
import Onboarding from '@/components/planner/Onboarding'
import Overview from '@/components/planner/Overview'
import PlanTab from '@/components/planner/PlanTab'
import BudgetTab from '@/components/planner/BudgetTab'
import TeamTab from '@/components/planner/TeamTab'
import ProjectSettings from '@/components/planner/ProjectSettings'
import { btnGhost, cardCls } from '@/components/planner/ui'
import type { PlannerCtx, PlannerTab } from '@/components/planner/types'
import { getOccasion } from '@/lib/planner/templates'
import {
  autoDone,
  plannerError,
  type PlannerBudgetItem,
  type PlannerExpense,
  type PlannerProject,
  type PlannerRequest,
  type PlannerTask,
  type PlannerTeamMember,
} from '@/lib/planner/core'
import Icon, { IconText } from '@/components/ui/Icon'

const PROJECT_KEY = 'azukita_planner_project'

const TABS: { id: PlannerTab; label: string }[] = [
  { id: 'home', label: 'Главная' },
  { id: 'plan', label: 'План' },
  { id: 'budget', label: 'Бюджет' },
  { id: 'team', label: 'Команда' },
]

export default function PlannerPage() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )

  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [projects, setProjects] = useState<PlannerProject[]>([])
  const [projectId, setProjectId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [guestStarted, setGuestStarted] = useState(false)
  const [tab, setTab] = useState<PlannerTab>('home')
  const [settingsOpen, setSettingsOpen] = useState(false)

  const [tasks, setTasks] = useState<PlannerTask[]>([])
  const [items, setItems] = useState<PlannerBudgetItem[]>([])
  const [expenses, setExpenses] = useState<PlannerExpense[]>([])
  const [team, setTeam] = useState<PlannerTeamMember[]>([])
  const [requests, setRequests] = useState<PlannerRequest[]>([])
  const [projectLoading, setProjectLoading] = useState(true)

  const project = projects.find((p) => p.id === projectId) || null

  const fail = useCallback((e: { message?: string } | null | undefined) => setError(plannerError(e)), [])

  // Вкладка из адреса: /planner#budget
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.replace('#', '') as PlannerTab
      if (TABS.some((t) => t.id === h)) setTab(h)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [])

  const goTab = useCallback((t: PlannerTab) => {
    setTab(t)
    try {
      window.history.replaceState(null, '', t === 'home' ? '/planner' : `/planner#${t}`)
    } catch {
      // не критично
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  // 1. Пользователь и его проекты
  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        setLoading(false)
        return
      }
      setUserId(user.id)
      const { data, error: e } = await supabase
        .from('planner_projects')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false })
      if (e) {
        fail(e)
        setLoading(false)
        return
      }
      const list = (data || []) as PlannerProject[]
      setProjects(list)
      let saved: string | null = null
      try {
        saved = window.localStorage.getItem(PROJECT_KEY)
      } catch {
        // localStorage может быть недоступен
      }
      setProjectId(list.find((p) => p.id === saved)?.id || list[0]?.id || null)
      setLoading(false)
    }
    load()
  }, [supabase, fail])

  // 2. Данные выбранного проекта
  const loadProject = useCallback(
    async (p: PlannerProject) => {
      setProjectLoading(true)
      const [tRes, iRes, eRes, mRes, rRes] = await Promise.all([
        supabase.from('planner_tasks').select('*').eq('project_id', p.id).order('stage').order('sort'),
        supabase.from('planner_budget_items').select('*').eq('project_id', p.id).order('sort'),
        supabase.from('planner_expenses').select('*').eq('project_id', p.id).order('spent_on', { ascending: false }),
        supabase.from('planner_team').select('*').eq('project_id', p.id).order('sort'),
        supabase
          .from('requests')
          .select('id, specialist_id, status, event_date, budget, offered_price, created_at')
          .eq('client_id', p.owner_id)
          .order('created_at', { ascending: false }),
      ])
      const firstError = tRes.error || iRes.error || eRes.error || mRes.error
      if (firstError) {
        fail(firstError)
        setProjectLoading(false)
        return
      }
      let taskList = (tRes.data || []) as PlannerTask[]
      const teamList = (mRes.data || []) as PlannerTeamMember[]
      setItems(((iRes.data || []) as PlannerBudgetItem[]).map((i) => ({ ...i, planned: Number(i.planned) })))
      setExpenses(((eRes.data || []) as PlannerExpense[]).map((x) => ({ ...x, amount: Number(x.amount) })))
      setTeam(teamList.map((m) => ({ ...m, price: m.price === null ? null : Number(m.price) })))

      // Заявки клиента с именами специалистов
      const reqRows = (rRes.data || []) as Omit<PlannerRequest, 'specialist_name' | 'specialist_category'>[]
      const ids = [...new Set(reqRows.map((r) => r.specialist_id).filter(Boolean))]
      const names: Record<string, { full_name: string | null; category: string | null }> = {}
      if (ids.length) {
        const { data: profs } = await supabase.from('profiles').select('id, full_name, category').in('id', ids)
        ;((profs || []) as { id: string; full_name: string | null; category: string | null }[]).forEach((pr) => (names[pr.id] = pr))
      }
      setRequests(
        reqRows.map((r) => ({
          ...r,
          specialist_name: names[r.specialist_id]?.full_name || null,
          specialist_category: names[r.specialist_id]?.category || null,
        }))
      )

      // Задачи, которые закрываются сами: дата, город, гости, бюджет и выбранный специалист
      const chosenCats = new Set(teamList.filter((m) => (m.status === 'site' || m.status === 'own') && m.category).map((m) => m.category))
      const fixes: { id: string; done: boolean }[] = []
      taskList.forEach((t) => {
        if (t.auto_key) {
          const want = autoDone(p, t.auto_key)
          if (want !== t.done) fixes.push({ id: t.id, done: want })
        } else if (!t.done && t.category && chosenCats.has(t.category) && /^Выбрать/.test(t.title)) {
          fixes.push({ id: t.id, done: true })
        }
      })
      if (fixes.length) {
        const now = new Date().toISOString()
        await Promise.all(
          fixes.map((f) => supabase.from('planner_tasks').update({ done: f.done, done_at: f.done ? now : null }).eq('id', f.id))
        )
        const map = new Map(fixes.map((f) => [f.id, f.done]))
        taskList = taskList.map((t) => (map.has(t.id) ? { ...t, done: map.get(t.id)!, done_at: map.get(t.id) ? now : null } : t))
      }
      setTasks(taskList)
      setProjectLoading(false)
    },
    [supabase, fail]
  )

  useEffect(() => {
    if (!project) return
    try {
      window.localStorage.setItem(PROJECT_KEY, project.id)
    } catch {
      // не критично
    }
    const timer = setTimeout(() => loadProject(project), 0)
    return () => clearTimeout(timer)
    // перезагружаем только при смене проекта
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, loadProject])

  const toggleTask = useCallback(
    async (task: PlannerTask) => {
      const done = !task.done
      const done_at = done ? new Date().toISOString() : null
      setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, done, done_at } : t)))
      const { error: e } = await supabase.from('planner_tasks').update({ done, done_at }).eq('id', task.id)
      if (e) {
        setTasks((list) => list.map((t) => (t.id === task.id ? task : t)))
        fail(e)
      }
    },
    [supabase, fail]
  )

  const onCreated = (p: PlannerProject) => {
    setProjects((list) => [p, ...list])
    setProjectId(p.id)
    setCreating(false)
    goTab('home')
  }

  const onSaved = (p: PlannerProject) => {
    setProjects((list) => list.map((x) => (x.id === p.id ? p : x)))
    loadProject(p)
  }

  const onDeleted = (id: string) => {
    const rest = projects.filter((p) => p.id !== id)
    setProjects(rest)
    setProjectId(rest[0]?.id || null)
    setSettingsOpen(false)
    goTab('home')
  }

  const ctx: PlannerCtx | null = project
    ? {
        supabase,
        project,
        tasks,
        items,
        expenses,
        team,
        requests,
        setTasks,
        setItems,
        setExpenses,
        setTeam,
        toggleTask,
        goTab,
        openSettings: () => setSettingsOpen(true),
        saveProject: onSaved,
        fail,
      }
    : null

  const occ = project ? getOccasion(project.occasion) : null

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="px-4 py-6 md:px-10 md:py-12 space-y-8 max-w-6xl mx-auto w-full">
        <header className="flex flex-col md:flex-row md:items-end justify-between border-b border-zinc-800 pb-6 gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl md:text-4xl font-light tracking-wide text-amber-100"><Icon name="spark" className="az-ii" /> Планер праздника</h1>
              <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] uppercase tracking-widest">
                бесплатно
              </span>
            </div>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-2">План, бюджет и команда в одном месте</p>
          </div>
          {userId && (
            <div className="flex flex-wrap items-center gap-2">
              {projects.length > 0 && !creating && (
                <select
                  value={projectId || ''}
                  onChange={(e) => setProjectId(e.target.value)}
                  aria-label="Выбрать праздник"
                  className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2 text-xs text-zinc-200 focus:outline-none focus:border-amber-500/50 max-w-[16rem]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {getOccasion(p.occasion).emoji} {p.title}
                    </option>
                  ))}
                </select>
              )}
              {project && !creating && (
                <button type="button" onClick={() => setSettingsOpen(true)} className={btnGhost} title="Изменить данные или удалить праздник">
                  <Icon name="gear" className="az-ii" /> Изменить / удалить
                </button>
              )}
              {projects.length > 0 && (
                <button type="button" onClick={() => setCreating((v) => !v)} className={btnGhost}>
                  {creating ? 'Отмена' : '+ Новый праздник'}
                </button>
              )}
              <Link href="/dashboard" className={btnGhost}>
                Кабинет
              </Link>
            </div>
          )}
        </header>

        {!userId ? (
          guestStarted ? (
            <Onboarding supabase={supabase} userId={null} onCreated={onCreated} onError={fail} error={error} />
          ) : (
            <Landing onStart={() => setGuestStarted(true)} />
          )
        ) : loading ? (
          <div className="text-center text-xs uppercase tracking-widest text-zinc-500 py-20">Загрузка...</div>
        ) : error && !project && !creating ? (
          <div className="rounded-3xl border border-red-500/30 bg-red-500/5 p-6 text-sm text-red-300">{error}</div>
        ) : creating || projects.length === 0 ? (
          <Onboarding supabase={supabase} userId={userId} onCreated={onCreated} onError={fail} error={error} />
        ) : ctx && occ ? (
          <>
            {error && (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/5 px-5 py-3 text-sm text-red-300 flex justify-between gap-4">
                <span>{error}</span>
                <button type="button" onClick={() => setError('')} className="text-red-200/70 hover:text-red-100">
                  <Icon name="x" className="az-ii" />
                </button>
              </div>
            )}
            <nav className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0" aria-label="Разделы планера">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => goTab(t.id)}
                  className={`shrink-0 px-5 py-2.5 rounded-full text-xs uppercase tracking-wider border transition ${
                    tab === t.id
                      ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500'
                      : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-amber-500/50 hover:text-amber-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>

            {projectLoading && (tasks.length === 0 || tasks[0].project_id !== ctx.project.id) ? (
              <div className="text-center text-xs uppercase tracking-widest text-zinc-500 py-20">Загрузка...</div>
            ) : (
              <>
                {tab === 'home' && <Overview ctx={ctx} />}
                {tab === 'plan' && <PlanTab ctx={ctx} />}
                {tab === 'budget' && <BudgetTab ctx={ctx} />}
                {tab === 'team' && <TeamTab ctx={ctx} />}
              </>
            )}

            {settingsOpen && (
              <ProjectSettings
                ctx={ctx}
                onClose={() => setSettingsOpen(false)}
                onSaved={(p) => {
                  onSaved(p)
                  setSettingsOpen(false)
                }}
                onDeleted={onDeleted}
              />
            )}
          </>
        ) : null}
      </div>
      <Footer />
    </main>
  )
}

function Landing({ onStart }: { onStart: () => void }) {
  return (
    <section className="space-y-8">
      <div className={`${cardCls} p-8 md:p-12 bg-gradient-to-br from-amber-500/10 via-zinc-900/40 to-zinc-900/40 border-amber-500/20`}>
        <h2 className="text-2xl md:text-3xl font-light text-amber-100 max-w-2xl leading-snug">
          Свадьба, день рождения, юбилей или крестины: спокойная подготовка шаг за шагом
        </h2>
        <p className="text-zinc-400 mt-4 max-w-2xl leading-relaxed">
          Ответьте на 6 вопросов, и планер составит персональный план с задачами по датам, поможет разложить бюджет и собрать
          команду специалистов. Это бесплатно.
        </p>
        <button
          type="button"
          onClick={onStart}
          className="inline-block mt-8 px-8 py-4 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
        >
          Начать планировать
        </button>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        {[
          ['🗓', 'План по этапам', 'Задачи расставлены по датам до праздника. Если времени мало, план сам сожмётся.'],
          ['💶', 'Бюджет', 'Свои суммы по статьям, расходы и остаток. Подсказка, как разложить бюджет.'],
          ['🤝', 'Команда', 'Ведущий, фотограф, DJ и другие: выбирайте в каталоге или объявите быстрый тендер.'],
        ].map(([icon, title, text]) => (
          <div key={title} className={`${cardCls} p-6`}>
            <div className="text-2xl mb-3"><IconText text={icon} /></div>
            <div className="text-zinc-100 mb-1">{title}</div>
            <p className="text-sm text-zinc-500 leading-relaxed">{text}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
