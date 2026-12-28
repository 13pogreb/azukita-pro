'use client'

// Покупка билетов AZUKITA на странице мероприятия: типы, количество, фактура на компанию, оплата Stripe.
import { useEffect, useMemo, useState } from 'react'
import { MAX_FREE_PER_ORDER, MAX_TICKETS_PER_ORDER, cashDeposit, euros, priceText, type PayMode, type TicketType } from '@/lib/tickets'
import Icon, { IconText } from '@/components/ui/Icon'

type SalesState = 'open' | 'soon' | 'closed' | 'cancelled' | 'failed' | 'off'

interface Props {
  eventId: string
  types: Pick<TicketType, 'id' | 'name' | 'description' | 'price_cents' | 'seats'>[]
  state: SalesState
  salesOpenText: string | null
  minGuests: number | null
  decisionText: string | null
  ticketsStatus: string
  vatRate: number
  includes: string | null
  refundPolicy: string
  /** Оплата на кассе разрешена: депозит за гостя (0 — бесплатная бронь); null — только картой */
  cashDepositCents: number | null
}

const input =
  'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50'

export default function BuyTickets(p: Props) {
  const [qty, setQty] = useState<Record<string, number>>({})
  const [left, setLeft] = useState<Record<string, number> | null>(null)
  const [sold, setSold] = useState<number | null>(null)
  const [status, setStatus] = useState(p.ticketsStatus)
  const [company, setCompany] = useState(false)
  const [c, setC] = useState({ name: '', nif: '', address: '' })
  const [mode, setMode] = useState<PayMode>('card')
  const [buyer, setBuyer] = useState({ name: '', phone: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    fetch('/api/tickets/availability?event=' + p.eventId, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return
        setLeft(Object.fromEntries((d.types || []).map((t: { id: string; left: number }) => [t.id, t.left])))
        setSold(d.guests ?? null)
        if (d.status) setStatus(d.status)
      })
      .catch(() => null)
    return () => {
      alive = false
    }
  }, [p.eventId])

  const total = useMemo(() => p.types.reduce((s, t) => s + (qty[t.id] || 0) * t.price_cents, 0), [qty, p.types])
  const count = Object.values(qty).reduce((s, n) => s + n, 0)
  const guests = p.types.reduce((s, t) => s + (qty[t.id] || 0) * t.seats, 0)
  const cashOn = p.cashDepositCents != null
  const deposit = cashOn ? cashDeposit(total, guests, p.cashDepositCents!) : 0
  // Только бесплатные билеты — регистрация
  const allFree = p.types.every((t) => t.price_cents === 0)
  const freeReg = count > 0 ? total === 0 : allFree
  const cash = cashOn && mode === 'cash' && !freeReg
  const needContact = cash || freeReg
  const open = p.state === 'open'
  const hold = Boolean(p.minGuests) && status === 'on_sale'

  function change(t: Props['types'][number], d: number) {
    setError('')
    setQty((q) => {
      const cur = q[t.id] || 0
      const limit = t.price_cents === 0 && allFree ? MAX_FREE_PER_ORDER : MAX_TICKETS_PER_ORDER
      const max = Math.min(limit - (count - cur), left?.[t.id] ?? MAX_TICKETS_PER_ORDER)
      const next = Math.max(0, Math.min(max, cur + d))
      return { ...q, [t.id]: next }
    })
  }

  async function pay() {
    if (!count || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/tickets/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: p.eventId,
          items: Object.entries(qty).filter(([, n]) => n > 0).map(([type_id, n]) => ({ type_id, qty: n })),
          company: company ? c : null,
          payMode: cash ? 'cash' : 'card',
          buyer: needContact ? buyer : null,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d.url) throw new Error(d.error || 'Не удалось открыть оплату. Попробуйте ещё раз.')
      // Бесплатная бронь сразу ведёт на билет
      window.location.href = d.url
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка')
      setBusy(false)
    }
  }

  const banner: Record<SalesState, string | null> = {
    open: null,
    off: null,
    soon: p.salesOpenText ? `Продажа билетов откроется ${p.salesOpenText}` : 'Продажа билетов скоро откроется',
    closed: 'Продажа билетов закрыта',
    cancelled: 'Мероприятие отменено. Всем покупателям мы вернули деньги.',
    failed: 'Не набралось гостей, мероприятие не состоится. Заморозки с карт сняты.',
  }

  return (
    <section id="tickets" className="rounded-3xl border border-amber-400/40 bg-gradient-to-b from-amber-400/10 to-zinc-900/60 p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm uppercase tracking-[0.2em] text-amber-300"><IconText text={allFree ? '📝 Регистрация' : '🎟 Билеты'} /></h2>
        {status === 'confirmed' && p.minGuests ? <span className="text-[11px] px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-300"><Icon name="check" className="az-ii" /> Состоится точно</span> : null}
      </div>

      {p.minGuests && status === 'on_sale' ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-2">
          <p className="text-sm text-zinc-200">
            Состоится, если наберётся <b>{p.minGuests}</b> гостей{p.decisionText ? <> (решение {p.decisionText})</> : null}.
          </p>
          {sold != null && (
            <>
              <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${Math.min(100, Math.round((sold / p.minGuests) * 100))}%` }} />
              </div>
              <p className="text-xs text-zinc-400">Уже {sold} из {p.minGuests}</p>
            </>
          )}
          <p className="text-xs text-zinc-500">Сейчас деньги только заморозятся на карте. Спишем, когда наберётся нужное число гостей. Если не наберётся, заморозка снимется сама.</p>
        </div>
      ) : null}

      {banner[p.state] && <p className="rounded-2xl border border-zinc-700 bg-zinc-950/60 px-4 py-3 text-sm text-zinc-300">{banner[p.state]}</p>}

      {open && (
        <div className="space-y-2">
          {p.types.map((t) => {
            const l = left?.[t.id]
            const soldOut = l === 0
            const n = qty[t.id] || 0
            return (
              <div key={t.id} className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${n ? 'border-amber-400/60 bg-amber-400/5' : 'border-zinc-800 bg-zinc-950/50'}`}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-zinc-100">{t.name}{t.seats > 1 && <span className="text-zinc-500"> · на {t.seats} чел.</span>}</p>
                  {t.description && <p className="text-xs text-zinc-500">{t.description}</p>}
                  <p className="text-sm font-semibold text-amber-200 mt-0.5">{priceText(t.price_cents)}</p>
                  {l != null && l > 0 && l <= 10 && <p className="text-[11px] text-orange-300">Осталось {l}</p>}
                </div>
                {soldOut ? (
                  <span className="text-xs text-zinc-500">Распродано</span>
                ) : (
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label="Меньше" onClick={() => change(t, -1)} disabled={!n} className="w-9 h-9 rounded-full border border-zinc-700 text-lg disabled:opacity-30">−</button>
                    <span className="w-5 text-center text-sm tabular-nums">{n}</span>
                    <button type="button" aria-label="Больше" onClick={() => change(t, 1)} className="w-9 h-9 rounded-full border border-amber-500/60 text-amber-200 text-lg">+</button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {open && cashOn && !freeReg && (
        <div className="grid grid-cols-2 gap-2">
          {(['card', 'cash'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`text-left rounded-2xl border px-3 py-2.5 ${mode === m ? 'border-amber-400 bg-amber-400/10' : 'border-zinc-800 bg-zinc-950/50'}`}
            >
              <span className="block text-sm text-zinc-100"><IconText text={m === 'card' ? '💳 Картой сейчас' : '💶 Наличными на кассе'} /></span>
              <span className="block text-[11px] text-zinc-500">
                {m === 'card' ? 'Билет сразу' : p.cashDepositCents ? `Депозит ${euros(p.cashDepositCents)} за гостя` : 'Бронь без оплаты'}
              </span>
            </button>
          ))}
        </div>
      )}
      {open && needContact && (
        <div className="space-y-2">
          <input className={input} placeholder="Ваше имя" value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} />
          <input className={input} type="tel" placeholder="Телефон (WhatsApp)" value={buyer.phone} onChange={(e) => setBuyer({ ...buyer, phone: e.target.value })} />
          <p className="text-xs text-zinc-400">
            {freeReg
              ? 'Регистрация бесплатная. Нужно войти на сайт. После регистрации откроется билет с QR-кодом.'
              : deposit > 0
              ? `Сейчас депозит ${euros(deposit)}, он входит в цену. На кассе наличными: ${euros(total - deposit)}. Если не придёте, депозит не возвращается.`
              : 'Бронь бесплатная, всю сумму оплатите наличными на кассе. Для брони нужно войти на сайт.'}
          </p>
        </div>
      )}

      {open && !freeReg && (
        <label className="flex items-start gap-2 text-xs text-zinc-400 cursor-pointer">
          <input type="checkbox" checked={company} onChange={(e) => setCompany(e.target.checked)} className="mt-0.5 accent-amber-500" />
          <span>Нужна фактура на компанию или автономо (с NIF)</span>
        </label>
      )}
      {open && company && (
        <div className="space-y-2">
          <input className={input} placeholder="Название компании или имя автономо" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} />
          <input className={input} placeholder="NIF / CIF / NIE" value={c.nif} onChange={(e) => setC({ ...c, nif: e.target.value })} />
          <input className={input} placeholder="Фискальный адрес" value={c.address} onChange={(e) => setC({ ...c, address: e.target.value })} />
        </div>
      )}

      {p.includes && (
        <div className="text-xs text-zinc-400">
          <p className="text-zinc-300 mb-1">Что входит:</p>
          <p className="whitespace-pre-line">{p.includes}</p>
        </div>
      )}

      {error && (
        <p className="text-sm text-red-300">
          {error}
          {/войдите/i.test(error) && <> <a href="/auth" className="underline text-amber-300">Войти</a></>}
        </p>
      )}

      {open && (
        <div className="az-above-nav sticky bottom-3 z-10">
          <button
            type="button"
            onClick={pay}
            disabled={!count || busy}
            className="w-full px-6 py-4 bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-700 disabled:text-zinc-400 text-zinc-950 font-bold rounded-full text-sm uppercase tracking-wider shadow-lg shadow-black/40"
          >
            {busy
              ? 'Секунду…'
              : !count
                ? allFree
                  ? 'Выберите количество мест'
                  : 'Выберите билеты'
                : freeReg
                  ? 'Зарегистрироваться'
                  : cash
                  ? deposit > 0
                    ? `Внести депозит · ${euros(deposit)}`
                    : 'Забронировать бесплатно'
                  : `${hold ? 'Забронировать' : 'Оплатить'} · ${euros(total)}`}
          </button>
          {!freeReg && <p className="text-[11px] text-zinc-500 text-center mt-2">Цена с IVA {p.vatRate}%. Оплата картой, Apple Pay или Google Pay через Stripe.</p>}
        </div>
      )}

      <details className="text-[11px] text-zinc-500">
        <summary className="cursor-pointer text-zinc-400">Условия возврата и продавец</summary>
        <p className="mt-2 whitespace-pre-line">{p.refundPolicy}</p>
        <p className="mt-2">Продавец билетов: AZUKITA PRO. После оплаты выдаём билет с QR-кодом и фактуру.</p>
      </details>
    </section>
  )
}
