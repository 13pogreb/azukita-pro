'use client'

import { useState } from 'react'
import { PLANNER_CITIES, getOccasion } from '@/lib/planner/templates'
import { rescheduleTasks, type PlannerProject } from '@/lib/planner/core'
import type { PlannerCtx } from './types'
import { btnGhost, btnPrimary, inputCls, labelCls } from './ui'
import Icon from '@/components/ui/Icon'

// Настройки праздника: имена, дата, город, гости, бюджет. При смене даты сроки задач пересчитываются.
export default function ProjectSettings({
  ctx,
  onClose,
  onSaved,
  onDeleted,
}: {
  ctx: PlannerCtx
  onClose: () => void
  onSaved: (p: PlannerProject) => void
  onDeleted: (id: string) => void
}) {
  const { project } = ctx
  const occ = getOccasion(project.occasion)
  const [title, setTitle] = useState(project.title)
  const [custom, setCustom] = useState(project.occasion_custom || '')
  const [date, setDate] = useState(project.event_date || '')
  const [dateNote, setDateNote] = useState(project.date_note || '')
  const [city, setCity] = useState(project.city || '')
  const [guests, setGuests] = useState(project.guests_count ? String(project.guests_count) : '')
  const [budget, setBudget] = useState(project.budget_total ? String(project.budget_total) : '')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    if (!title.trim()) return setErr(`Заполните поле «${occ.titleLabel}»`)
    const g = guests ? Math.round(Number(guests)) : null
    if (g !== null && (!Number.isFinite(g) || g < 0 || g > 5000)) return setErr('Проверьте число гостей')
    const b = budget ? Number(budget.replace(',', '.')) : null
    if (b !== null && (!Number.isFinite(b) || b < 0)) return setErr('Проверьте бюджет')
    setSaving(true)
    const { data, error } = await ctx.supabase
      .from('planner_projects')
      .update({
        title: title.trim(),
        occasion_custom: project.occasion === 'other' ? custom.trim() || null : project.occasion_custom,
        event_date: date || null,
        date_note: date ? null : dateNote.trim() || null,
        city: city.trim() || null,
        guests_count: g,
        budget_total: b,
      })
      .eq('id', project.id)
      .select()
      .single()
    if (error || !data) {
      setSaving(false)
      return setErr(error?.message || 'Не удалось сохранить')
    }
    const updated = data as PlannerProject
    // Дата поменялась — пересчитываем сроки задач из шаблона
    if (updated.event_date !== project.event_date) {
      const changes = rescheduleTasks(updated, ctx.tasks)
      await Promise.all(changes.map((c) => ctx.supabase.from('planner_tasks').update({ due_date: c.due_date }).eq('id', c.id)))
    }
    setSaving(false)
    onSaved(updated)
  }

  const remove = async () => {
    if (!window.confirm(`Удалить «${project.title}» со всеми задачами, бюджетом и командой? Это нельзя отменить.`)) return
    const { error } = await ctx.supabase.from('planner_projects').delete().eq('id', project.id)
    if (error) return setErr(error.message)
    onDeleted(project.id)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6" onClick={onClose}>
      <form
        onSubmit={save}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-xl max-h-[92vh] overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-t-3xl md:rounded-3xl p-6 md:p-8 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-light text-amber-100">
            {occ.emoji} О празднике
          </h2>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="w-9 h-9 rounded-full text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900">
            <Icon name="x" className="az-ii" />
          </button>
        </div>

        <label className="block">
          <span className={labelCls}>{occ.titleLabel}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputCls} />
        </label>
        {project.occasion === 'other' && (
          <label className="block">
            <span className={labelCls}>Какой праздник</span>
            <input value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={80} className={inputCls} />
          </label>
        )}
        <div className="grid md:grid-cols-2 gap-4">
          <label className="block">
            <span className={labelCls}>Дата</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} [color-scheme:dark]`} />
          </label>
          {!date && (
            <label className="block">
              <span className={labelCls}>Примерно</span>
              <input value={dateNote} onChange={(e) => setDateNote(e.target.value)} maxLength={120} placeholder="Например, весна 2027" className={inputCls} />
            </label>
          )}
        </div>
        {date !== (project.event_date || '') && <p className="text-xs text-amber-300/80 -mt-2">Сроки задач пересчитаются под новую дату.</p>}
        <label className="block">
          <span className={labelCls}>Город</span>
          <input list="planner-cities-settings" value={city} onChange={(e) => setCity(e.target.value)} maxLength={120} placeholder="Любой город Испании" className={inputCls} />
          <datalist id="planner-cities-settings">
            {PLANNER_CITIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className={labelCls}>Гостей</span>
            <input type="number" inputMode="numeric" min={0} value={guests} onChange={(e) => setGuests(e.target.value)} className={inputCls} />
          </label>
          <label className="block">
            <span className={labelCls}>Бюджет, €</span>
            <input type="number" inputMode="decimal" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} className={inputCls} />
          </label>
        </div>

        {err && <div className="text-sm text-red-400">{err}</div>}

        <div className="flex flex-col-reverse md:flex-row md:items-center justify-between gap-3 pt-2">
          <button type="button" onClick={remove} className="text-xs uppercase tracking-wider text-zinc-600 hover:text-red-300 py-2">
            Удалить праздник
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btnGhost}>
              Отмена
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Сохраняем...' : 'Сохранить'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
