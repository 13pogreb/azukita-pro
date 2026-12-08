'use client'

import { useEffect, useMemo, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { SPECIALIST_CATEGORIES, joinCategories, parseCategories } from '@/lib/categories'

export interface EditableProfile {
  id: string
  full_name: string | null
  category: string | null
  price: string | null
  description: string | null
  avatar_url: string | null
  portfolio_images: string[]
}

interface Props {
  profileId: string
  onClose: () => void
  onSaved: (profile: EditableProfile) => void
}

function toImageList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((v): v is string => typeof v === 'string' && v.length > 0)
}

// Окно в админке: администратор правит анкету любого специалиста.
// Изменения сразу видны на сайте (без повторной проверки), это разрешено базой только администратору.
export default function AdminProfileEditor({ profileId, onClose, onSaved }: Props) {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [form, setForm] = useState<EditableProfile | null>(null)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    supabase
      .from('profiles')
      .select('id, full_name, category, price, description, avatar_url, portfolio_images')
      .eq('id', profileId)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error || !data) {
          setLoadError('Не получилось загрузить анкету: ' + (error?.message || 'не найдена'))
          return
        }
        const row = data as Record<string, unknown>
        setForm({
          id: String(row.id),
          full_name: (row.full_name as string | null) ?? '',
          category: (row.category as string | null) ?? '',
          price: (row.price as string | null) ?? '',
          description: (row.description as string | null) ?? '',
          avatar_url: (row.avatar_url as string | null) ?? null,
          portfolio_images: toImageList(row.portfolio_images),
        })
      })
    return () => {
      cancelled = true
    }
  }, [supabase, profileId])

  const selectedCategories = form ? parseCategories(form.category) : []
  // Категории, которых нет в списке (старые записи), тоже показываем, чтобы не потерять
  const extraCategories = selectedCategories.filter((c) => !SPECIALIST_CATEGORIES.some((sc) => sc.value === c))

  const toggleCategory = (value: string) => {
    if (!form) return
    const next = selectedCategories.includes(value)
      ? selectedCategories.filter((c) => c !== value)
      : [...selectedCategories, value]
    setForm({ ...form, category: joinCategories(next) })
  }

  const handleSave = async () => {
    if (!form) return
    if (!form.full_name?.trim()) {
      alert('Укажите имя')
      return
    }
    setSaving(true)
    const changes = {
      full_name: form.full_name.trim(),
      category: form.category?.trim() || null,
      price: form.price?.trim() || null,
      description: form.description?.trim() || null,
      avatar_url: form.avatar_url,
      portfolio_images: form.portfolio_images,
    }
    const { data, error } = await supabase.from('profiles').update(changes).eq('id', form.id).select('id')
    setSaving(false)
    if (error) {
      alert('Не получилось сохранить: ' + error.message)
      return
    }
    if (!data || data.length === 0) {
      alert('Анкета не сохранилась: в базе нет прав администратора на изменение анкет.')
      return
    }
    onSaved({ ...form, ...changes })
  }

  const inputCls =
    'w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:outline-none focus:border-amber-500/60'
  const labelCls = 'text-xs uppercase tracking-wider text-zinc-400 font-medium'

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-0 md:p-4 z-50"
      onClick={onClose}
    >
      <div
        className="bg-zinc-900 md:border border-zinc-800 rounded-none md:rounded-3xl max-w-2xl w-full h-[100dvh] md:h-auto md:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 md:px-6 py-4 border-b border-zinc-800">
          <h3 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Редактировать анкету</h3>
          <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-300 text-2xl leading-none px-2" aria-label="Закрыть">
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 md:px-6 py-5 space-y-5">
          {loadError ? (
            <div className="text-sm text-red-300">{loadError}</div>
          ) : !form ? (
            <div className="text-xs uppercase tracking-widest text-zinc-500">Загрузка...</div>
          ) : (
            <>
              <p className="text-xs text-zinc-500">
                Изменения сразу появятся на сайте, без повторной проверки. Специалист увидит их в своём кабинете.
              </p>

              <div className="space-y-2">
                <label className={labelCls}>Имя на сайте</label>
                <input
                  className={inputCls}
                  value={form.full_name || ''}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className={labelCls}>Категории</label>
                <div className="flex flex-wrap gap-2">
                  {[...SPECIALIST_CATEGORIES, ...extraCategories.map((c) => ({ value: c, label: c }))].map((c) => {
                    const on = selectedCategories.includes(c.value)
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => toggleCategory(c.value)}
                        className={`px-3 py-2 rounded-full border text-xs transition ${
                          on ? 'bg-amber-500 text-zinc-950 border-amber-500 font-bold' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'
                        }`}
                      >
                        {c.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className={labelCls}>Цена</label>
                <input
                  className={inputCls}
                  value={form.price || ''}
                  placeholder="например, от 300€"
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className={labelCls}>Описание</label>
                <textarea
                  className={`${inputCls} min-h-[140px]`}
                  value={form.description || ''}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className={labelCls}>Фото профиля</label>
                {form.avatar_url ? (
                  <div className="flex items-center gap-3">
                    <img src={form.avatar_url} alt="" className="w-16 h-16 rounded-full object-cover border border-zinc-700" />
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, avatar_url: null })}
                      className="px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs rounded-xl transition"
                    >
                      Убрать фото
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-zinc-500">Фото нет</div>
                )}
              </div>

              <div className="space-y-2">
                <label className={labelCls}>Портфолио ({form.portfolio_images.length})</label>
                {form.portfolio_images.length === 0 ? (
                  <div className="text-xs text-zinc-500">Фотографий нет</div>
                ) : (
                  <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                    {form.portfolio_images.map((url, idx) => (
                      <div key={url + idx} className="relative">
                        <img src={url} alt="" className="w-full aspect-square object-cover rounded-xl border border-zinc-800" />
                        <button
                          type="button"
                          onClick={() =>
                            setForm({ ...form, portfolio_images: form.portfolio_images.filter((_, i) => i !== idx) })
                          }
                          className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/70 text-red-300 hover:text-red-200 text-sm"
                          aria-label="Убрать фото"
                          title="Убрать фото"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex gap-2 justify-end px-5 md:px-6 py-4 border-t border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs uppercase tracking-widest rounded-xl transition"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!form || saving}
            className="px-5 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-xl transition disabled:opacity-50"
          >
            {saving ? 'Сохраняю...' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  )
}
