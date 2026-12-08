'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

type Item = { id: string; concept: string; base: number; vat: number; rate: number; total: number; created: number; expires: number; status: string; url: string | null }
const euro = (cents: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100)
const labels: Record<string,string> = { paid: 'Оплачено', open: 'Ожидает оплаты', expired: 'Недействительна', processing: 'Обрабатывается' }
export default function OwnerPay() {
  const [concept, setConcept] = useState('')
  const [base, setBase] = useState('')
  const [rate, setRate] = useState(21)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [url, setUrl] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [next, setNext] = useState<string|null>(null)
  const [copied, setCopied] = useState(false)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const attempt = useRef<{ fingerprint: string; id: string } | null>(null)
  const lock = useRef(false)
  const cents = /^\d{1,5}(\.\d{1,2})?$/.test(base) ? Math.round(Number(base) * 100) : 0
  const vat = Math.round(cents * rate / 100)
  const load = useCallback(async (cursor?: string) => {
    setLoading(true)
    try {
      const r = await fetch('/api/owner-pay' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''), { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      setItems(old => cursor ? [...old, ...d.items.filter((i: Item) => !old.some(x => x.id === i.id))] : d.items)
      setNext(d.next)
    } catch { setError('Не удалось загрузить историю. Обновите её.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (lock.current || !confirmed) return
    lock.current = true; setBusy(true); setError(''); setUrl(''); setCopied(false)
    const fingerprint = JSON.stringify([concept.trim(), base, rate])
    if (!attempt.current || attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, id: crypto.randomUUID() }
    try {
      const r = await fetch('/api/owner-pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ concept, base, rate, confirmed, id: attempt.current.id }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      setUrl(d.url); setConfirmed(false); attempt.current = null
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : 'Ошибка') }
    finally { setBusy(false); lock.current = false }
  }
  async function cancel(id: string) {
    if (cancelling || !window.confirm('Отменить эту ссылку? Клиент больше не сможет по ней оплатить.')) return
    setCancelling(id); setError('')
    try {
      const r = await fetch('/api/owner-pay', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      setItems(old => old.map(i => i.id === id ? { ...i, status: 'expired', url: null } : i))
      if (items.find(i => i.id === id)?.url === url) setUrl('')
      await load()
    } catch (e) { setError(e instanceof Error ? e.message : 'Не удалось отменить ссылку') }
    finally { setCancelling(null) }
  }
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(true) }
    catch { setError('Не удалось скопировать. Выделите ссылку вручную.') }
  }
  const field = 'w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-white'
  const btn = 'rounded-xl bg-amber-400 text-black font-semibold px-4 py-3 disabled:opacity-40'
  return <div className="space-y-6">
    <form onSubmit={create} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
      <h2 className="text-lg font-bold">Создать ссылку на оплату</h2>
      <label className="block text-sm">Concepto del pago
        <input className={field} value={concept} onChange={e => { setConcept(e.target.value); setConfirmed(false) }} maxLength={200} required placeholder="Назначение платежа на испанском" disabled={busy}/>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">Сумма без IVA, €
          <input className={field} inputMode="decimal" value={base} onChange={e => { setBase(e.target.value.replace(',', '.')); setConfirmed(false) }} required disabled={busy} placeholder="300.00"/>
        </label>
        <label className="text-sm">Ставка IVA
          <select className={field} value={rate} onChange={e => { setRate(Number(e.target.value)); setConfirmed(false) }} disabled={busy}>
            <option value={21}>21%</option><option value={10}>10%</option><option value={4}>4%</option>
          </select>
        </label>
      </div>
      <div className="rounded-xl bg-zinc-800 p-4 space-y-2">
        <div className="flex justify-between"><span>Base imponible</span><span>{euro(cents)}</span></div>
        <div className="flex justify-between"><span>IVA ({rate}%)</span><span>{euro(vat)}</span></div>
        <div className="flex justify-between border-t border-zinc-600 pt-3 font-bold text-amber-400"><span>Total</span><span>{euro(cents + vat)}</span></div>
      </div>
      <label className="flex gap-2 text-sm text-zinc-300"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy}/> Подтверждаю реальную услугу, зарегистрированный вид деятельности и применимую ставку IVA. Factura оформляется отдельно.</label>
      <button className={btn+' w-full'} disabled={busy || !concept.trim() || cents<100 || !confirmed}>{busy ? 'Создаём...' : 'Создать ссылку Stripe'}</button>
      <p className="text-xs text-zinc-400">Ссылка одноразовая, действует до 24 часов. Комиссия Stripe применяется отдельно.</p>
    </form>
    {url && <section className="rounded-xl border border-emerald-700 p-4 space-y-3"><h2 className="font-bold text-emerald-400">Ссылка готова</h2><input className={field} value={url} readOnly onFocus={e=>e.target.select()}/><button className={btn} onClick={()=>copy(url)}>{copied?'Скопировано':'Скопировать ссылку'}</button></section>}
    {error && <p role="alert" className="text-red-400">{error}</p>}
    <section className="space-y-3"><div className="flex justify-between items-center"><h2 className="text-xl font-bold">История платежей</h2><button onClick={()=>load()} disabled={loading} className="text-amber-400">Обновить</button></div>
      {!items.length && <p className="text-zinc-400">{loading?'Загрузка...':'Нет платежей на этой странице'}</p>}
      {items.map(i=><article key={i.id} className="rounded-xl border border-zinc-800 p-4 space-y-2"><div className="flex justify-between gap-3"><strong className="break-all">{i.concept}</strong><span className={i.status==='paid'?'text-emerald-400':'text-amber-400'}>{labels[i.status]}</span></div><p className="text-zinc-400 text-sm">{new Date(i.created*1000).toLocaleString('ru-RU')} · {euro(i.base)} + IVA {i.rate}% ({euro(i.vat)})</p><p className="font-bold">{euro(i.total)}</p>{i.url && <button className="text-amber-400" onClick={()=>copy(i.url!)}>Копировать ссылку</button>}{i.status==='open' && <button type="button" disabled={!!cancelling} className="block text-red-400 hover:text-red-300 disabled:opacity-50" onClick={()=>cancel(i.id)}>{cancelling===i.id?'Отменяем...':'Отменить ссылку'}</button>}{i.status==='paid' && <p className="text-xs text-zinc-400">Оплата подтверждена Stripe. Возвраты проверяются в Stripe Dashboard; factura отдельно.</p>}</article>)}
      {next && <button className={btn} disabled={loading} onClick={()=>load(next)}>Загрузить ещё</button>}
    </section>
  </div>
}
