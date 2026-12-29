'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { clearGuestDraft, readGuestDraft, saveGuestDraft } from '@/lib/guestDraft'
import { OCCASIONS, PLANNER_CITIES, getOccasion, type OccasionId } from '@/lib/planner/templates'
import { autoDone, buildSchedule, isoToday, type PlannerProject } from '@/lib/planner/core'
import { btnPrimary, cardCls, inputCls, labelCls } from './ui'

const DRAFT_KEY = 'azukita_planner_draft'
type Draft = { occasion: OccasionId; custom: string; title: string; date: string; dateNote: string; city: string; guests: string; budget: string }

// Анкета из 6 вопросов. После неё сайт сам собирает план, статьи бюджета и роли команды.
export default function Onboarding({
  supabase,
  userId,
  onCreated,
  onError,
  error,
}: {
  supabase: SupabaseClient
  userId: string | null // null — гость: заполняет анкету, вход попросим в конце
  onCreated: (p: PlannerProject) => void
  onError: (e: { message?: string } | null) => void
  error: string
}) {
  const [occasion, setOccasion] = useState<OccasionId>('wedding')
  const [custom, setCustom] = useState('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [dateNote, setDateNote] = useState('')
  const [city, setCity] = useState('')
  const [guests, setGuests] = useState('')
  const [budget, setBudget] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [restored, setRestored] = useState(false)

  // Гость заполнил анкету, вошёл и вернулся: возвращаем его ответы
  useEffect(() => {
    const timer = setTimeout(() => {
      const d = readGuestDraft<Draft>(DRAFT_KEY)
      if (!d) return
      if (d.occasion && OCCASIONS.some((o) => o.id === d.occasion)) setOccasion(d.occasion)
      setCustom(d.custom || '')
      setTitle(d.title || '')
      setDate(d.date && d.date >= isoToday() ? d.date : '')
      setDateNote(d.dateNote || '')
      setCity(d.city || '')
      setGuests(d.guests || '')
      setBudget(d.budget || '')
      setRestored(true)
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  const occ = getOccasion(occasion)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!title.trim()) return setFormError(`Заполните поле «${occ.titleLabel}»`)
    if (date && date < isoToday()) return setFormError('Дата праздника не может быть в прошлом')
    const guestsNum = guests ? Math.round(Number(guests)) : null
    if (guestsNum !== null && (!Number.isFinite(guestsNum) || guestsNum < 0 || guestsNum > 5000))
      return setFormError('Проверьте число гостей')
    const budgetNum = budget ? Number(budget.replace(',', '.').replace(/\s/g, '')) : null
    if (budgetNum !== null && (!Number.isFinite(budgetNum) || budgetNum < 0)) return setFormError('Проверьте бюджет')

    if (!userId) {
      saveGuestDraft(DRAFT_KEY, { occasion, custom, title, date, dateNote, city, guests, budget } satisfies Draft)
      setSaving(true)
      window.location.href = `/auth?mode=signup&role=client&next=${encodeURIComponent('/planner')}`
      return
    }

    setSaving(true)
    const today = isoToday()
    const { data, error: e1 } = await supabase
      .from('planner_projects')
      .insert({
        owner_id: userId,
        occasion,
        occasion_custom: occasion === 'other' && custom.trim() ? custom.trim() : null,
        title: title.trim(),
        event_date: date || null,
        date_note: !date && dateNote.trim() ? dateNote.trim() : null,
        city: city.trim() || null,
        guests_count: guestsNum,
        budget_total: budgetNum,
        plan_start: today,
      })
      .select()
      .single()
    if (e1 || !data) {
      setSaving(false)
      onError(e1)
      return
    }
    const project = data as PlannerProject
    const plan = occ.plan

    const now = new Date().toISOString()
    const tasks = buildSchedule(plan, today, project.event_date).map((t) => {
      const done = autoDone(project, t.auto_key)
      return { ...t, project_id: project.id, done, done_at: done ? now : null }
    })
    const items = plan.budget.map((b, i) => ({ project_id: project.id, title: b.title, category: b.cat || null, planned: 0, sort: i }))
    const team = plan.roles.map((r, i) => ({
      project_id: project.id,
      role_key: r.key,
      label: r.label,
      category: r.cat || null,
      status: r.on ? 'searching' : 'off',
      sort: i,
    }))

    const [r1, r2, r3] = await Promise.all([
      supabase.from('planner_tasks').insert(tasks),
      supabase.from('planner_budget_items').insert(items),
      supabase.from('planner_team').insert(team),
    ])
    setSaving(false)
    const e2 = r1.error || r2.error || r3.error
    if (e2) {
      onError(e2)
      return
    }
    clearGuestDraft(DRAFT_KEY)
    onCreated(project)
  }

  return (
    <form onSubmit={submit} className={`${cardCls} p-6 md:p-10 space-y-8 max-w-3xl mx-auto`}>
      <div>
        <h2 className="text-2xl font-light text-amber-100">Расскажите о празднике</h2>
        <p className="text-sm text-zinc-500 mt-2">6 коротких вопросов. Всё можно поменять потом.</p>
        {restored && userId && (
          <p className="text-sm text-emerald-300 mt-3">Мы сохранили ваши ответы. Осталось нажать «Составить мой план».</p>
        )}
      </div>

      <div>
        <span className={labelCls}>1. Что празднуем</span>
        <div className="flex flex-wrap gap-2">
          {OCCASIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setOccasion(o.id)}
              className={`px-4 py-2.5 rounded-full border text-xs transition ${
                occasion === o.id
                  ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/50'
              }`}
            >
              {o.emoji} {o.label}
            </button>
          ))}
        </div>
        {occasion === 'other' && (
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            maxLength={80}
            placeholder="Какой праздник? Например, новоселье"
            className={`${inputCls} mt-3`}
          />
        )}
      </div>

      <label className="block">
        <span className={labelCls}>2. {occ.titleLabel}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={occ.titlePlaceholder} className={inputCls} />
      </label>

      <div className="grid md:grid-cols-2 gap-5">
        <label className="block">
          <span className={labelCls}>3. Дата праздника</span>
          <input type="date" min={isoToday()} value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} [color-scheme:dark]`} />
        </label>
        {!date && (
          <label className="block">
            <span className={labelCls}>Ещё не знаем точно</span>
            <input value={dateNote} onChange={(e) => setDateNote(e.target.value)} maxLength={120} placeholder="Например, весна 2027" className={inputCls} />
          </label>
        )}
      </div>

      <label className="block">
        <span className={labelCls}>4. Город</span>
        <input list="planner-cities" value={city} onChange={(e) => setCity(e.target.value)} maxLength={120} placeholder="Любой город Испании" className={inputCls} />
        <datalist id="planner-cities">
          {PLANNER_CITIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>

      <div className="grid md:grid-cols-2 gap-5">
        <label className="block">
          <span className={labelCls}>5. Сколько примерно гостей</span>
          <input type="number" inputMode="numeric" min={0} max={5000} value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="Например, 40" className={inputCls} />
        </label>
        <label className="block">
          <span className={labelCls}>6. Примерный бюджет, €</span>
          <input type="number" inputMode="decimal" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Например, 20000" className={inputCls} />
        </label>
      </div>

      {(formError || error) && <div className="text-sm text-red-400">{formError || error}</div>}

      <button type="submit" disabled={saving} className={`${btnPrimary} w-full py-4`}>
        {saving ? 'Секунду...' : 'Составить мой план'}
      </button>
      {!userId && (
        <p className="text-xs text-zinc-500 text-center">
          Дальше попросим войти или зарегистрироваться, чтобы сохранить план. Ответы не потеряются.
        </p>
      )}
    </form>
  )
}
