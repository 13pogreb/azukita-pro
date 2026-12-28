'use client'

// Кабинет рекламщика (блогер, таргетолог, SMM, агентство): анкета и пакеты услуг.
// Заявки и чат показывает общая страница кабинета ниже этого блока.
import { toast } from '@/components/ui/Toaster'
import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import { uploadImage, toJpeg } from '@/lib/uploadImage'
import {
  MARKETER_KINDS,
  MARKETER_TOPICS,
  PACKAGE_PRESETS,
  formatEuro,
  isBloggerKind,
  kindInfo,
  type MarketerKind,
  type MarketerPackage,
  type MarketerProfile,
} from '@/lib/marketers'

const input =
  'w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:border-amber-500 outline-none'
const label = 'block text-xs uppercase tracking-widest text-zinc-500 mb-2'
const card = 'bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-6'
const h2 = 'text-sm uppercase tracking-[0.2em] text-amber-400 font-medium'

type Form = {
  kind: MarketerKind
  display_name: string
  city: string
  bio: string
  avatar_url: string
  instagram_url: string
  tiktok_url: string
  website_url: string
  topics: string[]
  followers: string
  stats_image_url: string
  portfolio_images: string[]
}

const EMPTY: Form = {
  kind: 'blogger',
  display_name: '',
  city: '',
  bio: '',
  avatar_url: '',
  instagram_url: '',
  tiktok_url: '',
  website_url: '',
  topics: [],
  followers: '',
  stats_image_url: '',
  portfolio_images: [],
}

const EMPTY_PACKAGE = { title: '', price: '', description: '' }

export default function MarketerCabinet({ userId }: { userId: string }) {
  const supabase = getSupabase()
  const [loading, setLoading] = useState(true)
  const [tableMissing, setTableMissing] = useState(false)
  const [form, setForm] = useState<Form>(EMPTY)
  const [status, setStatus] = useState<{ status: string; note: string | null }>({ status: 'draft', note: null })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<string | null>(null)
  const [packages, setPackages] = useState<MarketerPackage[]>([])
  const [newPackage, setNewPackage] = useState(EMPTY_PACKAGE)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editPackage, setEditPackage] = useState(EMPTY_PACKAGE)
  const [busyPackage, setBusyPackage] = useState(false)

  useEffect(() => {
    const load = async () => {
      const [{ data, error }, { data: pk }] = await Promise.all([
        supabase.from('marketer_profiles').select('*').eq('id', userId).maybeSingle(),
        supabase.from('marketer_packages').select('*').eq('marketer_id', userId).order('created_at'),
      ])
      if (error) {
        setTableMissing(true)
        setLoading(false)
        return
      }
      const p = data as MarketerProfile | null
      if (p) {
        setForm({
          kind: p.kind || 'blogger',
          display_name: p.display_name || '',
          city: p.city || '',
          bio: p.bio || '',
          avatar_url: p.avatar_url || '',
          instagram_url: p.instagram_url || '',
          tiktok_url: p.tiktok_url || '',
          website_url: p.website_url || '',
          topics: p.topics || [],
          followers: p.followers ? String(p.followers) : '',
          stats_image_url: p.stats_image_url || '',
          portfolio_images: p.portfolio_images || [],
        })
        setStatus({ status: p.moderation_status, note: p.moderation_note })
      }
      setPackages((pk || []) as MarketerPackage[])
      setLoading(false)
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }))
  const isBlogger = isBloggerKind(form.kind)

  const upload = async (field: 'avatar_url' | 'stats_image_url' | 'portfolio_images', files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(field)
    try {
      if (field === 'portfolio_images') {
        const urls: string[] = []
        for (const f of Array.from(files).slice(0, 10 - form.portfolio_images.length)) {
          urls.push(await uploadImage(supabase, 'portfolio', await toJpeg(f), userId))
        }
        set('portfolio_images', [...form.portfolio_images, ...urls])
      } else {
        set(field, await uploadImage(supabase, 'avatars', files[0], userId))
      }
    } catch (e) {
      toast('Не получилось загрузить картинку: ' + (e instanceof Error ? e.message : ''), true)
    } finally {
      setUploading(null)
    }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.display_name.trim()) return toast('Укажите имя или название', true)
    if (!form.city.trim()) return toast('Укажите город', true)
    if (isBlogger && !form.instagram_url.trim() && !form.tiktok_url.trim())
      return toast('Укажите Instagram или TikTok, чтобы специалисты могли посмотреть ваш аккаунт', true)
    if (isBlogger && !form.stats_image_url)
      return toast('Загрузите скриншот статистики аккаунта: без него анкету не одобрят', true)
    setSaving(true)
    const followers = parseInt(form.followers.replace(/\D/g, ''), 10)
    const row = {
      id: userId,
      kind: form.kind,
      display_name: form.display_name.trim(),
      city: form.city.trim(),
      bio: form.bio.trim() || null,
      avatar_url: form.avatar_url || null,
      instagram_url: form.instagram_url.trim() || null,
      tiktok_url: form.tiktok_url.trim() || null,
      website_url: form.website_url.trim() || null,
      topics: form.topics,
      followers: Number.isFinite(followers) ? followers : null,
      stats_image_url: form.stats_image_url || null,
      portfolio_images: form.portfolio_images,
    }
    const { data, error } = await supabase.from('marketer_profiles').upsert(row).select('moderation_status, moderation_note').single()
    // Имя и фото дублируем в профиль, чтобы они были видны в заявках и чате
    await supabase
      .from('profiles')
      .update({ full_name: row.display_name, avatar_url: row.avatar_url, location: row.city })
      .eq('id', userId)
    setSaving(false)
    if (error) return toast('Ошибка при сохранении: ' + error.message, true)
    setStatus({ status: data?.moderation_status || 'pending', note: data?.moderation_note || null })
    toast('Анкета сохранена и отправлена на проверку администратору. После одобрения её увидят специалисты в разделе «Продвижение».')
  }

  const addPackage = async (e: React.FormEvent) => {
    e.preventDefault()
    const price = Number(newPackage.price.replace(',', '.').replace(/[^\d.]/g, ''))
    if (!newPackage.title.trim() || !Number.isFinite(price) || newPackage.price.trim() === '') {
      return toast('Укажите название и цену пакета', true)
    }
    if (status.status === 'draft') return toast('Сначала сохраните анкету, потом добавляйте пакеты', true)
    setBusyPackage(true)
    const { data, error } = await supabase
      .from('marketer_packages')
      .insert({ marketer_id: userId, title: newPackage.title.trim(), price, description: newPackage.description.trim() || null })
      .select('*')
      .single()
    setBusyPackage(false)
    if (error) return toast('Ошибка: ' + error.message, true)
    setPackages((prev) => [...prev, data as MarketerPackage])
    setNewPackage(EMPTY_PACKAGE)
  }

  const saveEdit = async (id: string) => {
    const price = Number(editPackage.price.replace(',', '.').replace(/[^\d.]/g, ''))
    if (!editPackage.title.trim() || !Number.isFinite(price)) return toast('Укажите название и цену пакета', true)
    setBusyPackage(true)
    const patch = { title: editPackage.title.trim(), price, description: editPackage.description.trim() || null }
    const { error } = await supabase.from('marketer_packages').update(patch).eq('id', id)
    setBusyPackage(false)
    if (error) return toast('Ошибка: ' + error.message, true)
    setPackages((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
    setEditingId(null)
  }

  const toggleActive = async (p: MarketerPackage) => {
    const { error } = await supabase.from('marketer_packages').update({ is_active: !p.is_active }).eq('id', p.id)
    if (error) return toast('Ошибка: ' + error.message, true)
    setPackages((prev) => prev.map((x) => (x.id === p.id ? { ...x, is_active: !p.is_active } : x)))
  }

  const removePackage = async (p: MarketerPackage) => {
    if (!window.confirm(`Удалить пакет «${p.title}»?`)) return
    const { error } = await supabase.from('marketer_packages').delete().eq('id', p.id)
    if (error) return toast('Ошибка: ' + error.message, true)
    setPackages((prev) => prev.filter((x) => x.id !== p.id))
  }

  if (loading) return <div className="text-xs text-zinc-500 uppercase tracking-widest">Загрузка анкеты…</div>

  if (tableMissing) {
    return (
      <section className="border border-amber-500/30 bg-amber-500/10 text-amber-200 rounded-3xl p-6 text-sm">
        Раздел «Продвижение» ещё не включён в базе. Администратору нужно выполнить скрипт supabase/marketers.sql.
      </section>
    )
  }

  return (
    <>
      <StatusBanner status={status.status} note={status.note} />

      <form onSubmit={save} className={card}>
        <h2 className={h2}>Моя анкета</h2>

        <div>
          <span className={label}>Кто вы</span>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {MARKETER_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => set('kind', k.id)}
                className={`text-left px-4 py-3 rounded-2xl border transition ${
                  form.kind === k.id
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-100'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <div className="text-sm font-medium">
                  {k.icon} {k.label}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5 leading-snug">{k.hint}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-full overflow-hidden bg-zinc-800 border border-zinc-700 shrink-0 flex items-center justify-center text-2xl">
            {form.avatar_url ? <img src={form.avatar_url} alt="" className="w-full h-full object-cover" /> : kindInfo(form.kind).icon}
          </div>
          <label className="px-4 py-2.5 bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 rounded-xl text-xs uppercase tracking-wider text-zinc-300 cursor-pointer">
            {uploading === 'avatar_url' ? 'Загрузка…' : form.avatar_url ? 'Сменить фото' : 'Загрузить фото или логотип'}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => upload('avatar_url', e.target.files)} />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={label}>{form.kind === 'agency' ? 'Название агентства' : 'Имя или ник'}</label>
            <input className={input} value={form.display_name} onChange={(e) => set('display_name', e.target.value)} placeholder="Например, Мария Lifestyle" />
          </div>
          <div>
            <label className={label}>Город</label>
            <input className={input} value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="Например, Барселона" />
          </div>
          <div>
            <label className={label}>Instagram {isBlogger ? '' : '(необязательно)'}</label>
            <input className={input} value={form.instagram_url} onChange={(e) => set('instagram_url', e.target.value)} placeholder="@nickname или ссылка" />
          </div>
          <div>
            <label className={label}>TikTok (необязательно)</label>
            <input className={input} value={form.tiktok_url} onChange={(e) => set('tiktok_url', e.target.value)} placeholder="@nickname или ссылка" />
          </div>
          {!isBlogger && (
            <div className="md:col-span-2">
              <label className={label}>Сайт или портфолио (необязательно)</label>
              <input className={input} value={form.website_url} onChange={(e) => set('website_url', e.target.value)} placeholder="https://…" />
            </div>
          )}
        </div>

        <div>
          <span className={label}>Тематика {isBlogger ? 'блога' : 'и с кем работаете'}</span>
          <div className="flex flex-wrap gap-2">
            {MARKETER_TOPICS.map((t) => {
              const on = form.topics.includes(t)
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => set('topics', on ? form.topics.filter((x) => x !== t) : [...form.topics, t])}
                  className={`px-3 py-1.5 rounded-full text-xs border transition ${
                    on ? 'bg-amber-500/20 text-amber-200 border-amber-500/40' : 'bg-zinc-950 text-zinc-400 border-zinc-800'
                  }`}
                >
                  {t}
                </button>
              )
            })}
          </div>
        </div>

        {isBlogger && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={label}>Подписчиков</label>
              <input className={input} inputMode="numeric" value={form.followers} onChange={(e) => set('followers', e.target.value)} placeholder="Например, 25000" />
            </div>
            <div>
              <span className={label}>Скриншот статистики</span>
              <div className="flex items-center gap-3">
                {form.stats_image_url && (
                  <a href={form.stats_image_url} target="_blank" rel="noreferrer">
                    <img src={form.stats_image_url} alt="" className="w-12 h-12 rounded-lg object-cover border border-zinc-700" />
                  </a>
                )}
                <label className="px-4 py-3 bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 rounded-xl text-xs uppercase tracking-wider text-zinc-300 cursor-pointer">
                  {uploading === 'stats_image_url' ? 'Загрузка…' : form.stats_image_url ? 'Заменить' : 'Загрузить'}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => upload('stats_image_url', e.target.files)} />
                </label>
              </div>
              <p className="text-[11px] text-zinc-500 mt-2">
                Охваты и география аудитории за последний месяц. Видит только администратор: так мы проверяем, что подписчики живые.
              </p>
            </div>
          </div>
        )}

        <div>
          <label className={label}>О себе и результаты</label>
          <textarea
            className={input}
            rows={4}
            value={form.bio}
            onChange={(e) => set('bio', e.target.value)}
            placeholder={
              isBlogger
                ? 'Кто ваша аудитория, что обычно рекламируете, какие результаты были у заказчиков'
                : 'С какими нишами работаете, какие результаты получали клиенты (заявки, охваты, стоимость заявки)'
            }
          />
        </div>

        <div>
          <span className={label}>{isBlogger ? 'Примеры рекламы (необязательно)' : 'Кейсы: скриншоты результатов и примеры работ'}</span>
          <div className="flex flex-wrap gap-2">
            {form.portfolio_images.map((u) => (
              <div key={u} className="relative">
                <img src={u} alt="" className="w-20 h-20 rounded-xl object-cover border border-zinc-700" />
                <button
                  type="button"
                  onClick={() => set('portfolio_images', form.portfolio_images.filter((x) => x !== u))}
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-zinc-900 border border-zinc-700 text-xs text-zinc-300"
                  aria-label="Убрать"
                >
                  ×
                </button>
              </div>
            ))}
            {form.portfolio_images.length < 10 && (
              <label className="w-20 h-20 rounded-xl border border-dashed border-zinc-700 hover:border-amber-500/50 flex items-center justify-center text-xs text-zinc-500 cursor-pointer text-center">
                {uploading === 'portfolio_images' ? '…' : '+ Добавить'}
                <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload('portfolio_images', e.target.files)} />
              </label>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || uploading !== null}
          className="w-full md:w-auto px-8 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-xl transition disabled:opacity-60"
        >
          {saving ? 'Сохранение…' : 'Сохранить и отправить на проверку'}
        </button>
      </form>

      <section className={card}>
        <div>
          <h2 className={h2}>Мои пакеты и цены</h2>
          <p className="text-xs text-zinc-500 mt-2">
            Специалисты выбирают пакет и отправляют вам заявку. Дальше вы договариваетесь в чате на сайте.
          </p>
        </div>

        {packages.length > 0 && (
          <div className="space-y-3">
            {packages.map((p) =>
              editingId === p.id ? (
                <div key={p.id} className="bg-zinc-950 border border-amber-500/30 rounded-2xl p-4 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input className={`${input} md:col-span-2`} value={editPackage.title} onChange={(e) => setEditPackage({ ...editPackage, title: e.target.value })} />
                    <input className={input} inputMode="decimal" value={editPackage.price} onChange={(e) => setEditPackage({ ...editPackage, price: e.target.value })} />
                  </div>
                  <textarea className={input} rows={2} value={editPackage.description} onChange={(e) => setEditPackage({ ...editPackage, description: e.target.value })} placeholder="Что входит" />
                  <div className="flex gap-2">
                    <button type="button" disabled={busyPackage} onClick={() => saveEdit(p.id)} className="px-4 py-2 bg-amber-500 text-zinc-950 font-bold text-xs uppercase rounded-xl">
                      Сохранить
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="px-4 py-2 text-xs text-zinc-400">
                      Отмена
                    </button>
                  </div>
                </div>
              ) : (
                <div key={p.id} className={`bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${p.is_active ? '' : 'opacity-60'}`}>
                  <div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-amber-100 font-medium">{p.title}</span>
                      <span className="font-mono text-emerald-400 text-sm">{formatEuro(p.price)}</span>
                      {!p.is_active && <span className="text-[10px] uppercase tracking-widest text-zinc-500">скрыт</span>}
                    </div>
                    {p.description && <p className="text-xs text-zinc-400 mt-1">{p.description}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(p.id)
                        setEditPackage({ title: p.title, price: String(p.price), description: p.description || '' })
                      }}
                      className="px-3 py-2 text-xs rounded-xl border border-zinc-700 text-zinc-300"
                    >
                      Редактировать
                    </button>
                    <button type="button" onClick={() => toggleActive(p)} className="px-3 py-2 text-xs rounded-xl border border-zinc-700 text-zinc-300">
                      {p.is_active ? 'Скрыть' : 'Показать'}
                    </button>
                    <button type="button" onClick={() => removePackage(p)} className="px-3 py-2 text-xs rounded-xl border border-red-500/20 text-red-400">
                      Удалить
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        <form onSubmit={addPackage} className="border-t border-zinc-800 pt-5 space-y-3">
          <div className="text-xs text-zinc-400">Новый пакет</div>
          {PACKAGE_PRESETS[form.kind].length > 0 && (
            <div className="flex flex-wrap gap-2">
              {PACKAGE_PRESETS[form.kind].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNewPackage({ ...newPackage, title: t })}
                  className="px-3 py-1.5 rounded-full text-xs border bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-amber-500/40"
                >
                  + {t}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input className={`${input} md:col-span-2`} value={newPackage.title} onChange={(e) => setNewPackage({ ...newPackage, title: e.target.value })} placeholder="Название, например «Рилс + 3 сторис»" />
            <input className={input} inputMode="decimal" value={newPackage.price} onChange={(e) => setNewPackage({ ...newPackage, price: e.target.value })} placeholder="Цена, €" />
          </div>
          <textarea className={input} rows={2} value={newPackage.description} onChange={(e) => setNewPackage({ ...newPackage, description: e.target.value })} placeholder="Что входит, сроки (необязательно)" />
          <button type="submit" disabled={busyPackage} className="px-6 py-2.5 bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-zinc-950 border border-amber-500/30 font-bold text-xs uppercase tracking-wider rounded-xl transition disabled:opacity-60">
            + Добавить пакет
          </button>
        </form>
      </section>
    </>
  )
}

function StatusBanner({ status, note }: { status: string; note: string | null }) {
  let tone = 'border-amber-500/30 bg-amber-500/10 text-amber-200'
  let title = ''
  let text = ''
  if (status === 'draft') {
    title = 'Заполните анкету'
    text = 'Заполните анкету и нажмите «Сохранить». Она уйдёт на проверку администратору. После одобрения её увидят специалисты и рестораны в разделе «Продвижение».'
  } else if (status === 'pending') {
    title = 'Анкета на проверке'
    text = 'Администратор проверяет анкету. Пока специалисты её не видят.'
  } else if (status === 'rejected') {
    tone = 'border-red-500/30 bg-red-500/10 text-red-200'
    title = 'Анкета не прошла проверку'
    text = (note ? `Причина: ${note}. ` : '') + 'Исправьте анкету и сохраните снова, она повторно уйдёт на проверку.'
  } else {
    tone = 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
    title = 'Анкета одобрена'
    text = 'Специалисты и рестораны видят вас в разделе «Продвижение» и могут заказать пакет. Если измените анкету, она снова уйдёт на проверку.'
  }
  return (
    <section className={`border rounded-3xl p-6 space-y-1 ${tone}`}>
      <h2 className="text-sm uppercase tracking-[0.2em] font-medium">{title}</h2>
      <p className="text-sm opacity-90">{text}</p>
    </section>
  )
}
