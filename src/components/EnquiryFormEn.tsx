'use client'

import { useState } from 'react'

// English enquiry form for the agency page. Sends to the same endpoint as the Russian form;
// the event type is prefixed with [EN] so the team knows to reply in English.

const EVENT_TYPES = ['Wedding', 'Birthday / Anniversary', 'Corporate event', "Children's party", 'Family dinner / Christening', 'Other']

const input = 'w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none'

export default function EnquiryFormEn() {
  const [eventType, setEventType] = useState(EVENT_TYPES[0])
  const [eventDate, setEventDate] = useState('')
  const [city, setCity] = useState('')
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [website, setWebsite] = useState('') // honeypot
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!city.trim() || !name.trim() || contact.trim().length < 5) {
      setError('Please fill in the city, your name and a phone / WhatsApp number or e-mail.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/turnkey-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: `[EN] ${eventType}`,
          event_date: eventDate,
          city,
          client_name: name,
          contact,
          website,
        }),
      })
      const json = (await res.json().catch(() => null)) as { ok?: boolean } | null
      if (res.status === 429) {
        setError('Too many requests from this device. Please message us on WhatsApp: +34 641 55 12 45.')
        return
      }
      if (!res.ok || !json?.ok) {
        setError('Something went wrong. Please try again or message us on WhatsApp: +34 641 55 12 45.')
        return
      }
      setSent(true)
    } catch {
      setError('Network error. Please check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <div className="rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-sm text-emerald-200">
        Thank you! We have received your enquiry and will get back to you shortly.
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="grid sm:grid-cols-2 gap-4" noValidate>
      <label className="space-y-1.5 text-xs text-zinc-400">
        <span>Type of event</span>
        <select value={eventType} onChange={(e) => setEventType(e.target.value)} className={input}>
          {EVENT_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label className="space-y-1.5 text-xs text-zinc-400">
        <span>Date (if known)</span>
        <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className={input} />
      </label>
      <label className="space-y-1.5 text-xs text-zinc-400">
        <span>City or area</span>
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Alicante, Altea, Torrevieja…" className={input} required />
      </label>
      <label className="space-y-1.5 text-xs text-zinc-400">
        <span>Your name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete="name" required />
      </label>
      <label className="space-y-1.5 text-xs text-zinc-400 sm:col-span-2">
        <span>Phone / WhatsApp or e-mail</span>
        <input value={contact} onChange={(e) => setContact(e.target.value)} className={input} autoComplete="tel" required />
      </label>
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        className="hidden"
        aria-hidden="true"
      />
      {error && <p className="sm:col-span-2 text-sm text-red-300">{error}</p>}
      <div className="sm:col-span-2 flex flex-col sm:flex-row gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="flex-1 px-6 py-3.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-full"
        >
          {submitting ? 'Sending…' : 'Send enquiry'}
        </button>
        <a
          href="https://wa.me/34641551245?text=Hello!%20I%27d%20like%20to%20discuss%20planning%20an%20event%20with%20AZUKITA."
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 px-6 py-3.5 border border-emerald-500/40 hover:border-emerald-400 text-emerald-300 font-semibold text-xs uppercase tracking-wider rounded-full text-center"
        >
          Message us on WhatsApp
        </a>
      </div>
    </form>
  )
}
