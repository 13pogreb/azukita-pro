'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { getSupabase } from '@/lib/useCurrentUser'
import Icon from '@/components/ui/Icon'

type Offer = { status: string; price: number; fee_amount: number }
const euro = (amount: number) => amount.toLocaleString('ru-RU', { style: 'currency', currency: 'EUR' })

function PaymentResult() {
  const params = useSearchParams()
  const id = params.get('offer')
  const cancelled = params.get('cancelled') === '1'
  const [offer, setOffer] = useState<Offer | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    const refresh = async () => {
      if (!id) { if (active) setError('Предложение не указано.'); return }
      try {
        const db = getSupabase()
        const { data: { user } } = await db.auth.getUser()
        if (!user) { if (active) setError('Войдите в аккаунт, чтобы проверить оплату.'); return }
        const { data, error } = await db.from('offers').select('status,price,fee_amount').eq('id', id).eq('client_id', user.id).maybeSingle()
        if (!active) return
        if (error || !data) { setError('Не удалось получить предложение.'); return }
        setOffer(data as Offer); setError('')
      } catch { if (active) setError('Не удалось проверить оплату. Попробуйте позже.') }
    }
    void refresh()
    const timer = setInterval(refresh, 3000)
    return () => { active = false; clearInterval(timer) }
  }, [id])
  const retry = async () => {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/stripe/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offerId: id }) })
      const data = await res.json()
      if (!res.ok || !data.url) throw new Error(data.error || 'Не удалось открыть оплату.')
      window.location.assign(data.url)
    } catch (e) { setError(e instanceof Error ? e.message : 'Не удалось открыть оплату.') }
    finally { setBusy(false) }
  }
  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <section className="rounded-3xl border border-zinc-700 bg-zinc-900 p-6 text-zinc-100 space-y-5">
        <h1 className="text-2xl font-bold">Сервисный сбор AZUKITA</h1>
        {offer?.status === 'paid' ? (
          <div role="status" className="space-y-3">
            <h2 className="text-xl font-semibold text-emerald-400"><Icon name="check" className="az-ii" /> Сбор оплачен.</h2>
            <p>Оплачено: {euro(Number(offer.fee_amount))}</p>
            <p>Остаток <strong>{euro(Math.max(0, Number(offer.price) - Number(offer.fee_amount)))}</strong> вы платите специалисту напрямую.</p>
          </div>
        ) : (
          <div role="status" className="space-y-3">
            <h2 className="text-lg font-medium">{cancelled ? 'Оплата не завершена' : 'Проверяем подтверждение Stripe…'}</h2>
            <p className="text-zinc-400">Статус обновится после получения подтверждения оплаты.</p>
            {cancelled && offer?.status === 'accepted' && <button type="button" disabled={busy} onClick={() => void retry()} className="rounded-xl bg-amber-500 text-zinc-950 px-4 py-2 font-semibold disabled:opacity-50">Повторить оплату</button>}
          </div>
        )}
        {error && <p role="alert" className="text-red-400">{error}</p>}
        <Link className="inline-block rounded-xl border border-zinc-600 px-4 py-2 hover:border-amber-500" href="/dashboard">Вернуться в кабинет</Link>
      </section>
    </main>
  )
}

export default function Page() {
  return <Suspense fallback={<p className="p-6">Проверяем оплату…</p>}><PaymentResult /></Suspense>
}
