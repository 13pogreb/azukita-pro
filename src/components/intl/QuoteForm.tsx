'use client'

// Форма заявки на испанском и английском. Регистрация не нужна: заявка приходит агентству туда же, куда и русская.
// В начале типа праздника стоит [ES] или [EN], чтобы было видно, на каком языке отвечать.
import Link from 'next/link'
import { useState } from 'react'
import { LEGAL_PATHS, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'

const input = 'w-full px-4 py-3'

export default function QuoteForm({ lang, professional }: { lang: IntlLang; professional?: string }) {
  const t = UI[lang].form
  const [type, setType] = useState(0)
  const [date, setDate] = useState('')
  const [city, setCity] = useState('')
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [website, setWebsite] = useState('') // ловушка для спам-ботов
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!city.trim() || !name.trim() || contact.trim().length < 5) {
      setError(t.required)
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/turnkey-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Сервер принимает до 80 символов
          event_type: `[${lang.toUpperCase()}] ${t.types[type][1]}${professional ? ` → ${professional}` : ''}`.slice(0, 80),
          event_date: date,
          city,
          client_name: name,
          contact,
          website,
        }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean } | null
      if (!res.ok || !json?.ok) {
        setError(res.status === 429 ? t.limit : t.failed)
        return
      }
      setSent(true)
    } catch {
      setError(t.network)
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <div role="status" className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-sm text-emerald-200">
        {t.sent}
      </div>
    )
  }

  const waText = professional ? `${t.whatsappText} ${t.whatsappPro} ${professional}` : t.whatsappText
  return (
    <form onSubmit={submit} className="grid sm:grid-cols-2 gap-4" noValidate>
      <label className="space-y-1.5 text-xs text-zinc-400">
        <span>{t.type}</span>
        <select value={type} onChange={(e) => setType(Number(e.target.value))} className={input}>
          {t.types.map(([label], i) => (
            <option key={label} value={i}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1.5 text-xs text-zinc-400">
        <span>{t.date}</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
      </label>
      <label className="space-y-1.5 text-xs text-zinc-400">
        <span>{t.city}</span>
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Alicante, Altea, Torrevieja…" className={input} required />
      </label>
      <label className="space-y-1.5 text-xs text-zinc-400">
        <span>{t.name}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete="name" required />
      </label>
      <label className="space-y-1.5 text-xs text-zinc-400 sm:col-span-2">
        <span>{t.contact}</span>
        <input value={contact} onChange={(e) => setContact(e.target.value)} className={input} required />
      </label>
      <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden="true" />
      {error && (
        <p role="alert" className="sm:col-span-2 text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="sm:col-span-2 flex flex-col sm:flex-row gap-3">
        <button type="submit" disabled={submitting} className="az-btn is-pri flex-1 disabled:opacity-60">
          {submitting ? t.sending : t.send}
        </button>
        <a href={`https://wa.me/34641551245?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer" className="az-btn flex-1">
          {t.whatsapp}
        </a>
      </div>
      <p className="sm:col-span-2 text-xs text-zinc-500">
        {t.consent}{' '}
        <Link href={LEGAL_PATHS.privacy[lang]} className="underline underline-offset-4">
          {t.privacy}
        </Link>
        .
      </p>
    </form>
  )
}
