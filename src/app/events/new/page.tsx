'use client'

// «Добавить мероприятие»: организатор предлагает событие в афишу. Оно уходит на модерацию
// и появляется на сайте только после одобрения администратором.
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import { uploadImage } from '@/lib/uploadImage'
import {
  EVENT_CATEGORIES,
  EVENT_CITIES,
  EVENTS_TITLE,
  MODERATION_LABELS,
  canonicalCity,
  eventPath,
  formatEventWhen,
  provinceForCity,
  zonedToUtcIso,
  type ModerationStatus,
} from '@/lib/events'

const input =
  'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50'
const label = 'block text-[10px] uppercase tracking-widest text-zinc-500 mb-2'

interface Mine {
  id: string
  slug: string
  title: string
  starts_at: string
  ends_at: string | null
  time_unknown: boolean
  timezone: string
  moderation_status: ModerationStatus
  moderation_note: string | null
}

const EMPTY = {
  title: '',
  category: 'concerts',
  city: 'Torrevieja',
  venue_name: '',
  address: '',
  date: '',
  time: '',
  end_date: '',
  free: false,
  price: '',
  ticket_url: '',
  source_url: '',
  organizer_name: '',
  language: '',
  summary: '',
}

function validUrl(v: string) {
  if (!v) return true
  try {
    const u = new URL(v)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

export default function NewEventPage() {
  const { loading, user } = useCurrentUser()
  const [form, setForm] = useState(EMPTY)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [mine, setMine] = useState<Mine[]>([])
  const set = (k: keyof typeof EMPTY, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))

  const loadMine = useCallback(async (uid: string) => {
    const { data } = await getSupabase()
      .from('events')
      .select('id, slug, title, starts_at, ends_at, time_unknown, timezone, moderation_status, moderation_note')
      .eq('submitted_by', uid)
      .order('created_at', { ascending: false })
      .limit(20)
    setMine((data || []) as Mine[])
  }, [])

  useEffect(() => {
    if (user) void Promise.resolve().then(() => loadMine(user.id))
  }, [user, loadMine])

  if (loading) return <Center text="Загрузка..." />
  if (!user) {
    return (
      <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex items-center justify-center px-5">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-2xl font-light text-amber-100">Добавить мероприятие в афишу</h1>
          <p className="text-sm text-zinc-400">Чтобы предложить мероприятие, войдите или зарегистрируйтесь — это бесплатно.</p>
          <Link href="/auth?next=/events/new" className="inline-block px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
            Войти
          </Link>
        </div>
      </main>
    )
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const title = form.title.trim()
    if (title.length < 3) return setError('Укажите название мероприятия')
    if (!form.date) return setError('Укажите дату')
    const startsAt = zonedToUtcIso(form.date, form.time || '00:00')
    if (!startsAt || new Date(startsAt).getTime() < Date.now() - 86400000) return setError('Дата должна быть в будущем')
    const endsAt = form.end_date ? zonedToUtcIso(form.end_date, '23:59') : null
    if (form.end_date && (!endsAt || endsAt < startsAt)) return setError('Дата окончания раньше даты начала')
    if (!validUrl(form.ticket_url) || !validUrl(form.source_url)) return setError('Проверьте ссылки: они должны начинаться с https://')
    const price = form.free ? null : form.price ? Number(form.price.replace(',', '.')) : null
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 100000)) return setError('Некорректная цена')

    setBusy(true)
    try {
      const db = getSupabase()
      const image_url = file ? await uploadImage(db, 'events', file, user.id) : null
      const city = canonicalCity(form.city)
      const { error: err } = await db.from('events').insert({
        title: title.slice(0, 200),
        category: form.category,
        city,
        province: provinceForCity(city),
        venue_name: form.venue_name.trim().slice(0, 200) || null,
        address: form.address.trim().slice(0, 300) || null,
        starts_at: startsAt,
        ends_at: endsAt,
        time_unknown: !form.time,
        is_free: form.free ? true : price !== null ? false : null,
        price_min: price,
        ticket_url: form.ticket_url.trim() || null,
        source_url: form.source_url.trim() || null,
        organizer_name: form.organizer_name.trim().slice(0, 200) || null,
        language: form.language.trim().slice(0, 40) || null,
        summary_ru: form.summary.trim().slice(0, 1500) || null,
        image_url,
      })
      if (err) throw err
      setDone(true)
      setForm(EMPTY)
      setFile(null)
      await loadMine(user.id)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message || err)
      setError(/relation|does not exist|schema cache/.test(msg) ? 'Раздел афиши ещё настраивается. Попробуйте позже.' : msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 px-4 py-8 md:py-12">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="space-y-2">
          <Link href="/events" className="text-xs text-zinc-500 hover:text-zinc-300">← {EVENTS_TITLE} — афиша</Link>
          <h1 className="text-2xl md:text-3xl font-light text-amber-100">Добавить мероприятие</h1>
          <p className="text-sm text-zinc-400">
            Бесплатно. После проверки администратором событие появится в афише и, возможно, в Telegram-канале «{EVENTS_TITLE}».
          </p>
        </div>

        {done && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            Спасибо! Мероприятие отправлено на проверку. Статус виден ниже.
          </div>
        )}
        {error && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>}

        <form onSubmit={submit} className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 md:p-7 grid md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={label}>Название *</label>
            <input className={input} value={form.title} maxLength={200} onChange={(e) => set('title', e.target.value)} required />
          </div>
          <div>
            <label className={label}>Категория</label>
            <select className={input} value={form.category} onChange={(e) => set('category', e.target.value)}>
              {EVENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.emoji} {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Город *</label>
            <input className={input} list="event-cities" value={form.city} maxLength={80} onChange={(e) => set('city', e.target.value)} required />
            <datalist id="event-cities">
              {EVENT_CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.ru}
                </option>
              ))}
            </datalist>
          </div>
          <div>
            <label className={label}>Площадка</label>
            <input className={input} value={form.venue_name} maxLength={200} onChange={(e) => set('venue_name', e.target.value)} placeholder="Например, Teatro Municipal" />
          </div>
          <div>
            <label className={label}>Адрес</label>
            <input className={input} value={form.address} maxLength={300} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div>
            <label className={label}>Дата *</label>
            <input type="date" className={input} value={form.date} onChange={(e) => set('date', e.target.value)} required />
          </div>
          <div>
            <label className={label}>Время начала (по Испании)</label>
            <input type="time" className={input} value={form.time} onChange={(e) => set('time', e.target.value)} />
          </div>
          <div>
            <label className={label}>Дата окончания (если несколько дней)</label>
            <input type="date" className={input} value={form.end_date} onChange={(e) => set('end_date', e.target.value)} />
          </div>
          <div>
            <label className={label}>Цена, €</label>
            <div className="flex items-center gap-3">
              <input className={input} inputMode="decimal" value={form.price} disabled={form.free} onChange={(e) => set('price', e.target.value)} placeholder="от" />
              <label className="flex items-center gap-2 text-xs text-zinc-300 whitespace-nowrap">
                <input type="checkbox" checked={form.free} onChange={(e) => set('free', e.target.checked)} /> Бесплатно
              </label>
            </div>
          </div>
          <div>
            <label className={label}>Ссылка на билеты</label>
            <input className={input} value={form.ticket_url} maxLength={800} onChange={(e) => set('ticket_url', e.target.value)} placeholder="https://" />
          </div>
          <div>
            <label className={label}>Официальная страница</label>
            <input className={input} value={form.source_url} maxLength={800} onChange={(e) => set('source_url', e.target.value)} placeholder="https://" />
          </div>
          <div>
            <label className={label}>Организатор</label>
            <input className={input} value={form.organizer_name} maxLength={200} onChange={(e) => set('organizer_name', e.target.value)} />
          </div>
          <div>
            <label className={label}>Язык мероприятия</label>
            <input className={input} value={form.language} maxLength={40} onChange={(e) => set('language', e.target.value)} placeholder="Русский, испанский…" />
          </div>
          <div className="md:col-span-2">
            <label className={label}>Короткое описание на русском</label>
            <textarea className={`${input} min-h-28`} value={form.summary} maxLength={1500} onChange={(e) => set('summary', e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <label className={label}>Афиша (картинка, можно с телефона)</label>
            <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs text-zinc-400" />
            <p className="text-[11px] text-zinc-600 mt-1">Загружайте только свои афиши или картинки, на которые у вас есть права. Мы уменьшим её автоматически.</p>
          </div>
          <div className="md:col-span-2">
            <button disabled={busy} className="w-full md:w-auto px-8 py-3.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
              {busy ? 'Отправляем…' : 'Отправить на проверку'}
            </button>
          </div>
        </form>

        {mine.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">Мои мероприятия</h2>
            <div className="divide-y divide-zinc-800/70 rounded-3xl border border-zinc-800 bg-zinc-900/40">
              {mine.map((m) => (
                <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    {m.moderation_status === 'approved' ? (
                      <Link href={eventPath(m.slug)} className="text-sm text-amber-100 hover:underline">{m.title}</Link>
                    ) : (
                      <div className="text-sm text-zinc-200">{m.title}</div>
                    )}
                    <div className="text-xs text-zinc-500">{formatEventWhen(m)}</div>
                    {m.moderation_note && <div className="text-xs text-red-300 mt-1">Комментарий: {m.moderation_note}</div>}
                  </div>
                  <span className="text-[10px] uppercase tracking-wider text-zinc-400">{MODERATION_LABELS[m.moderation_status]}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}

function Center({ text }: { text: string }) {
  return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">{text}</div>
}
