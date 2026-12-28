'use client'

import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import type { ChatRequest } from './ChatWindow'
import Icon from '@/components/ui/Icon'

type Offer = {
  id: string; price: number; event_date: string; details: string;
  deposit_note: string; cancellation_terms: string; fee_amount: number;
  status: 'sent' | 'accepted' | 'paid' | 'cancelled'; created_at: string
}
const labels = { sent: 'Отправлено', accepted: 'Ожидает оплаты', paid: 'Оплачено', cancelled: 'Отменено' }
const euro = (value: number) => Number(value).toLocaleString('ru-RU', { style: 'currency', currency: 'EUR' })
const field = 'w-full rounded-xl bg-zinc-950 border border-zinc-700 p-2 text-zinc-100'
const button = 'rounded-xl bg-amber-500 text-zinc-950 px-3 py-2 font-semibold disabled:opacity-50'

export default function ChatOffers({ request, userId, onOfferStatus }: { request: ChatRequest; userId: string; onOfferStatus: (status: Offer['status'] | null) => void }) {
  const specialist = request.specialist_id === userId
  const client = request.client_id === userId
  const closed = ['cancelled', 'rejected', 'completed', 'paid'].includes(request.status)
  const [offers, setOffers] = useState<Offer[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [price, setPrice] = useState('')
  const [date, setDate] = useState(request.event_date?.slice(0, 10) || '')
  const [details, setDetails] = useState('')
  const [deposit, setDeposit] = useState('')
  const [terms, setTerms] = useState('')
  const load = async () => {
    const { data, error } = await getSupabase().from('offers').select('id,price,event_date,details,deposit_note,cancellation_terms,fee_amount,status,created_at').eq('request_id', request.id).order('created_at', { ascending: false })
    if (error) throw error
    return data as Offer[]
  }
  useEffect(() => {
    let active = true
    const refresh = async () => {
      try {
        const data = await load()
        if (active) { setOffers(data); setReady(true) }
      } catch { /* Existing chat remains usable before migration. */ }
    }
    void refresh()
    const timer = setInterval(refresh, 4000)
    return () => { active = false; clearInterval(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.id])
  const send = async () => {
    setBusy(true); setError('')
    try {
      const { error } = await getSupabase().rpc('send_offer', {
        p_request: request.id, p_price: Number(price), p_event_date: date,
        p_details: details, p_deposit_note: deposit, p_cancellation_terms: terms,
      })
      if (error) throw error
      setOffers(await load()); setOpen(false)
    } catch { setError('Не удалось отправить предложение. Проверьте данные и статус заявки.') }
    finally { setBusy(false) }
  }
  const accept = async (id: string) => {
    setBusy(true); setError('')
    try {
      const offer = offers.find(o => o.id === id)
      if (offer && Number(offer.fee_amount) === 0) {
        const { error } = await getSupabase().rpc('accept_offer', { p_offer: id })
        if (error) throw error
        setOffers(await load())
        return
      }
      const res = await fetch('/api/stripe/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ offerId: id }) })
      const data = await res.json()
      if (!res.ok || !data.url) { setError(data.error || 'Не удалось открыть оплату.'); return }
      window.location.assign(data.url)
    } catch { setError('Не удалось подтвердить предложение. Возможно, оно изменилось.') }
    finally { setBusy(false) }
  }
  const active = offers.find(o => o.status !== 'cancelled')
  const activeStatus = active?.status ?? null
  useEffect(() => { onOfferStatus(ready ? activeStatus : null) }, [ready, activeStatus, onOfferStatus])
  if (!ready || (!specialist && !client)) return null
  return (
    <section className="mt-4 space-y-3 text-sm" aria-label="Предложения по заявке">
      {offers.map(o => (
        <article key={o.id} className="rounded-2xl border border-amber-500/40 bg-zinc-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between gap-2"><strong className="text-amber-300">Предложение специалиста</strong><span className="text-zinc-400">{o.status === 'paid' && Number(o.fee_amount) === 0 ? 'Бронь подтверждена' : labels[o.status]}</span></div>
          <div className="text-xs text-zinc-400">Цена предложения (включая сервисный сбор)</div>
          <div className="text-2xl font-bold text-zinc-100">{euro(o.price)}</div>
          <p className="text-zinc-300">Дата: {o.event_date.split('-').reverse().join('.')}</p>
          <p className="whitespace-pre-wrap break-words"><strong>Что входит:</strong> {o.details}</p>
          <p className="whitespace-pre-wrap break-words"><strong>Бронь специалиста:</strong> {o.deposit_note}</p>
          <p className="whitespace-pre-wrap break-words"><strong>Условия отмены:</strong> {o.cancellation_terms}</p>
          <div className="border-y border-zinc-700 py-3 space-y-2">
            <div className="flex justify-between gap-3"><span>Оплата специалисту напрямую</span><strong>{euro(Math.max(0, Number(o.price) - Number(o.fee_amount)))}</strong></div>
            <div className="flex justify-between gap-3 text-amber-300"><span>Сервисный сбор AZUKITA</span><strong>{euro(o.fee_amount)}</strong></div>
            <div className="flex justify-between gap-3 pt-2 border-t border-zinc-700"><strong>Общая стоимость</strong><strong>{euro(Math.max(Number(o.price), Number(o.fee_amount)))}</strong></div>
          </div>
          <ol className="space-y-1 text-xs text-zinc-300" aria-label="Этапы предложения">
            <li><Icon name="check" className="az-ii" /> Специалист отправил предложение</li>
            {(o.status === 'accepted' || o.status === 'paid') && <li><Icon name="check" className="az-ii" /> Клиент подтвердил предложение</li>}
            {o.status === 'paid' && <li className="text-emerald-300"><Icon name="check" className="az-ii" /> {Number(o.fee_amount) === 0 ? 'Бронирование без сбора' : 'Сервисный сбор оплачен'}</li>}
            {o.status === 'cancelled' && <li>Предложение отменено</li>}
          </ol>
          {client && !closed && (o.status === 'sent' || o.status === 'accepted') && <button type="button" className={button} disabled={busy} onClick={() => void accept(o.id)}>{busy ? 'Подтверждаем…' : Number(o.fee_amount) === 0 ? 'Подтвердить бронирование бесплатно' : o.status === 'sent' ? 'Подтвердить и оплатить сбор — ' + euro(o.fee_amount) : 'Оплатить сбор — ' + euro(o.fee_amount)}</button>}
          {client && !closed && (o.status === 'sent' || o.status === 'accepted') && <p className="text-xs text-zinc-400">{Number(o.fee_amount) === 0 ? 'Вы приглашены специалистом: сбор не взимается. После подтверждения откроются контакты.' : 'Сейчас оплачивается только сервисный сбор через Stripe. Остаток оплачивается специалисту напрямую.'}</p>}
          {o.status === 'paid' && client && <p className="text-emerald-300">{Number(o.fee_amount) === 0 ? 'Бронь подтверждена без сбора. Сумму' : 'Сбор оплачен. Остаток'} {euro(Math.max(0, Number(o.price) - Number(o.fee_amount)))} вы платите специалисту напрямую.</p>}
          {o.status === 'accepted' && <p className="text-zinc-400">Предложение подтверждено. Сбор ещё не оплачен.</p>}
        </article>
      ))}
      {specialist && request.client_id && !closed && (!active || active.status === 'sent') && (
        <>
          <button type="button" className={button} onClick={() => setOpen(v => !v)}>{open ? 'Закрыть форму' : 'Отправить предложение'}</button>
          {open && <form className="space-y-3 rounded-2xl border border-zinc-700 p-4 bg-zinc-900" onSubmit={e => { e.preventDefault(); void send() }}>
            {active && <p className="text-zinc-400">Новое предложение заменит ранее отправленное.</p>}
            <label className="block">Итоговая цена (€)<input className={field} type="number" min="0.01" max="9999999999.99" step="0.01" required value={price} onChange={e => setPrice(e.target.value)} /></label>
            <label className="block">Дата события<input className={field} type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>
            <label className="block">Что входит<textarea className={field} required maxLength={5000} value={details} onChange={e => setDetails(e.target.value)} /></label>
            <label className="block">Размер брони специалиста<textarea className={field} required maxLength={2000} value={deposit} onChange={e => setDeposit(e.target.value)} /></label>
            <label className="block">Условия отмены<textarea className={field} required maxLength={2000} value={terms} onChange={e => setTerms(e.target.value)} /></label>
            <p className="text-zinc-400">Для своих приглашённых клиентов сбор 0 €. Для остальных сервисный сбор входит в итоговую цену: 10%, минимум 10 €. Если цена ниже 10 €, общая сумма составит 10 €. Остаток клиент оплачивает вам напрямую.</p>
            <button className={button} disabled={busy} type="submit">{busy ? 'Отправка…' : 'Отправить'}</button>
          </form>}
        </>
      )}
      {error && <p role="alert" className="text-red-400">{error}</p>}
    </section>
  )
}
