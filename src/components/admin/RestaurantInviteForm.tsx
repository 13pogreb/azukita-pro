'use client'

import Link from 'next/link'
import { useState } from 'react'

export default function RestaurantInviteForm() {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const create = async () => {
    setBusy(true); setUrl(''); setMessage('')
    try {
      const res = await fetch('/api/admin/restaurant-invites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error === 'forbidden' || data.error === 'unauthorized' ? 'Требуются права администратора.' : 'Не удалось создать приглашение. Проверьте настройку бота и SQL.')
      setUrl(data.url)
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Ошибка') }
    finally { setBusy(false) }
  }
  return <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-12">
    <div className="max-w-xl mx-auto space-y-6">
      <Link href="/admin" className="text-sm text-amber-300">← Админка</Link>
      <h1 className="text-2xl font-semibold">Пригласить ресторан</h1>
      <form className="space-y-4 rounded-3xl border border-zinc-800 p-6" onSubmit={e => { e.preventDefault(); void create() }}>
        <label className="block space-y-2"><span className="text-sm text-zinc-300">Название ресторана</span>
          <input required maxLength={120} value={name} onChange={e => setName(e.target.value)} className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3" />
        </label>
        <button disabled={busy || !name.trim()} className="rounded-xl bg-amber-400 text-zinc-950 px-5 py-3 font-semibold disabled:opacity-50">{busy ? 'Создаём…' : 'Создать приглашение'}</button>
        {message && <p role="alert" className="text-zinc-300 text-sm">{message}</p>}
        {url && <div className="space-y-3"><p className="text-sm text-zinc-400">Одноразовая ссылка действует 72 часа. Передайте её ресторану лично.</p>
          <input readOnly value={url} onFocus={e => e.currentTarget.select()} className="w-full rounded-xl bg-zinc-900 border border-zinc-800 p-3 text-sm" />
          <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setMessage('Ссылка скопирована') } catch { setMessage('Скопируйте ссылку из поля') } }} className="text-amber-300">Копировать ссылку</button>
        </div>}
      </form>
    </div>
  </main>
}
