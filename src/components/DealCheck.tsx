'use client'

// Кабинет клиента → «Как прошло мероприятие?»: после даты мероприятия клиент подтверждает сделку,
// указывает итоговую сумму и сразу оставляет отзыв. Правила в базе: supabase/deal-confirmations.sql
import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import { parseAmount } from '@/lib/loyalty'
import { isClosedRequestStatus } from '@/lib/requestStatus'
import Icon from '@/components/ui/Icon'

export type DealCheckRequest = {
  id: string
  specialist_id: string
  event_date: string | null
  status: string | null
  offered_price?: string | null
  budget?: string | null
  deal_amount?: number | null
}

export default function DealCheck({
  requests,
  specialistNames,
  clientName,
}: {
  requests: DealCheckRequest[] // заявки клиента, у которых дата мероприятия уже прошла
  specialistNames: Record<string, string>
  clientName: string
}) {
  const [answered, setAnswered] = useState<Set<string> | null>(null)
  const ids = requests.map((r) => r.id).join(',')

  useEffect(() => {
    if (!ids) return
    const load = async () => {
      const { data, error } = await getSupabase()
        .from('deal_confirmations')
        .select('request_id')
        .in('request_id', ids.split(','))
      // Таблицы ещё нет (SQL не запущен) — блок не показываем
      if (error) return
      setAnswered(new Set(((data || []) as { request_id: string }[]).map((d) => d.request_id)))
    }
    void load()
  }, [ids])

  if (!answered) return null
  const pending = requests.filter((r) => !answered.has(r.id))
  if (pending.length === 0) return null

  return (
    <section className="bg-zinc-900/60 border border-amber-400/40 rounded-3xl p-5 md:p-8 space-y-5">
      <div className="border-b border-zinc-800 pb-4 space-y-1">
        <h2 className="text-sm uppercase tracking-[0.2em] text-amber-300 font-medium"><Icon name="spark" className="az-ii" /> Как прошло мероприятие?</h2>
        <p className="text-xs text-zinc-400">
          Ответ видит только администратор AZUKITA. Он помогает нам держать в каталоге честных специалистов.
        </p>
      </div>
      <div className="space-y-4">
        {pending.map((r) => (
          <DealCheckItem
            key={r.id}
            request={r}
            specialistName={specialistNames[r.specialist_id] || 'специалист'}
            clientName={clientName}
            onDone={() => setAnswered((prev) => new Set([...(prev || []), r.id]))}
          />
        ))}
      </div>
    </section>
  )
}

function DealCheckItem({
  request: r,
  specialistName,
  clientName,
  onDone,
}: {
  request: DealCheckRequest
  specialistName: string
  clientName: string
  onDone: () => void
}) {
  const closed = isClosedRequestStatus(r.status)
  const [happened, setHappened] = useState<boolean | null>(null)
  const guess = r.deal_amount ?? parseAmount(r.offered_price) ?? parseAmount(r.budget)
  const [amount, setAmount] = useState(guess != null ? String(guess) : '')
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const date = r.event_date ? new Date(r.event_date + 'T12:00:00').toLocaleDateString('ru-RU') : ''

  const send = async (didHappen: boolean) => {
    setBusy(true)
    setError('')
    const supabase = getSupabase()
    const sum = didHappen && !closed ? parseAmount(amount) : null
    const { error: e1 } = await supabase.rpc('confirm_deal', {
      p_request: r.id,
      p_happened: didHappen,
      p_amount: sum,
    })
    if (e1) {
      setBusy(false)
      setError('Не получилось сохранить. Попробуйте ещё раз.')
      return
    }
    if (didHappen && !closed && rating > 0) {
      const { data: auth } = await supabase.auth.getUser()
      const { error: e2 } = await supabase.from('reviews').insert([
        {
          request_id: r.id,
          specialist_id: r.specialist_id,
          client_id: auth.user?.id,
          author_name: clientName || 'Клиент AZUKITA',
          rating,
          comment: comment.trim() || null,
        },
      ])
      // 23505: отзыв по этой заявке уже есть — это не ошибка
      if (e2 && e2.code !== '23505') {
        setBusy(false)
        setError('Ответ сохранён, но отзыв не отправился. Его можно оставить в заявке ниже.')
        onDone()
        return
      }
    }
    setBusy(false)
    onDone()
  }

  return (
    <div className="bg-zinc-950 border border-zinc-800/80 rounded-2xl p-4 md:p-5 space-y-4">
      <p className="text-sm text-zinc-200">
        {closed ? (
          <>Мероприятие всё-таки состоялось с этим специалистом?<br /></>
        ) : 'Мероприятие '}
        {date && <span className="text-amber-200">{date}</span>}{' '}{!closed && 'с '}
        <a href={`/specialist/${r.specialist_id}`} className="text-amber-300 hover:underline">
          {specialistName}
        </a>{' '}
        {!closed && 'состоялось?'}
      </p>

      {(closed || happened === null) && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => closed ? void send(true) : setHappened(true)}
            className="px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-amber-400 transition"
          >
            {closed ? 'Да' : 'Да, состоялось'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => send(false)}
            className="px-5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-300 text-xs uppercase tracking-wider hover:bg-zinc-800 transition"
          >
            {closed ? 'Нет' : 'Нет, не работали'}
          </button>
        </div>
      )}

      {!closed && happened && (
        <div className="space-y-3">
          <label className="block text-xs text-zinc-400 space-y-1">
            <span>Какую итоговую сумму выставил специалист, €?</span>
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="например 1500"
              className="w-full sm:w-60 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200 focus:border-amber-500 outline-none"
            />
          </label>

          <div className="space-y-2">
            <span className="block text-xs text-zinc-400">Ваш отзыв о специалисте</span>
            <div className="flex gap-1" role="radiogroup" aria-label="Оценка">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} из 5`}
                  onClick={() => setRating(n)}
                  className={`text-2xl leading-none transition ${n <= rating ? 'text-amber-400' : 'text-zinc-700 hover:text-zinc-500'}`}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Как всё прошло? Что понравилось?"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => send(true)}
              className="px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-amber-400 transition disabled:opacity-50"
            >
              {busy ? 'Отправка...' : rating > 0 ? 'Отправить ответ и отзыв' : 'Отправить ответ'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setHappened(null)}
              className="px-4 py-2.5 rounded-xl text-zinc-500 text-xs uppercase tracking-wider hover:text-zinc-300"
            >
              Назад
            </button>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}
