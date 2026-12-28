import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import QRCode from 'qrcode'
import Footer from '@/components/Footer'
import { adminDb } from '@/lib/server/telegram'
import { fulfilBySessionId, loadTicketEvent, telegramTicketLink } from '@/lib/server/tickets'
import { eventPath, eventPlace, formatEventWhen } from '@/lib/events'
import { SITE_URL } from '@/lib/site'
import { TICKET_STATUS_TEXT, euros, priceText, googleCalendarUrl, invoiceLabel, DEFAULT_REFUND_POLICY } from '@/lib/tickets'
import Icon from '@/components/ui/Icon'

export const metadata: Metadata = { title: 'Ваш билет — AZUKITA Tickets', robots: { index: false, follow: false } }

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ paid?: string }> }

const btn = 'text-center px-5 py-3 rounded-full text-xs uppercase tracking-wider border'

async function Order({ params, searchParams }: Props) {
  await connection()
  const { token } = await params
  const { paid } = await searchParams
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token) || !process.env.SUPABASE_SERVICE_ROLE_KEY) notFound()
  const db = adminDb()
  let { data: o } = await db.from('ticket_orders').select('*').eq('token', token).maybeSingle()
  if (!o) notFound()
  // Покупатель вернулся из Stripe раньше webhook: проверяем оплату сами
  if (o.status === 'pending' && paid && o.stripe_session_id) {
    await fulfilBySessionId(o.stripe_session_id).catch(() => null)
    o = (await db.from('ticket_orders').select('*').eq('id', o.id).maybeSingle()).data || o
  }
  const e = await loadTicketEvent(db, o.event_id)
  if (!e) notFound()
  const valid = ['paid', 'authorized', 'reserved'].includes(o.status)
  const cashDue = o.cash_due_cents && !o.cash_paid_at ? o.cash_due_cents : 0
  const { data: tickets } = valid
    ? await db.from('tickets').select('code, type_name, seats, checked_in_at').eq('order_id', o.id).order('created_at')
    : { data: [] }
  const qrs = await Promise.all((tickets || []).map((t) => QRCode.toDataURL(t.code, { width: 480, margin: 2, errorCorrectionLevel: 'M' })))
  const tg = valid ? await telegramTicketLink(token) : null
  const place = eventPlace(e) || ''
  const cal = googleCalendarUrl(e.title, e.starts_at, e.ends_at, [e.venue_name, e.address, e.city].filter(Boolean).join(', '), `Билет: ${SITE_URL}/tickets/order/${token}`)
  const invoice = invoiceLabel(o.invoice_series, o.invoice_year, o.invoice_number)
  const tone = valid ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10' : o.status === 'pending' ? 'text-amber-200 border-amber-500/40 bg-amber-500/10' : 'text-red-300 border-red-500/40 bg-red-500/10'

  return (
    <div className="space-y-6">
      <div className={`rounded-2xl border px-4 py-3 text-sm ${tone}`}>
        {o.status === 'pending' ? 'Ждём подтверждение оплаты. Обновите страницу через минуту.' : o.status === 'reserved' && o.amount_cents === 0 ? 'Вы зарегистрированы ✓' : TICKET_STATUS_TEXT[o.status]}
        {o.status === 'authorized' && e.min_guests ? ` (нужно ${e.min_guests} гостей)` : ''}
      </div>

      <div className="space-y-1">
        <h1 className="text-2xl font-light text-amber-100">{e.title}</h1>
        <p className="text-sm text-zinc-300"><Icon name="cal" className="az-ii" /> {formatEventWhen(e)}</p>
        {place && <p className="text-sm text-zinc-300"><Icon name="pin" className="az-ii" /> {place}</p>}
        <p className="text-sm text-zinc-400">Заказ: {o.quantity} бил. · {priceText(o.amount_cents)}{o.buyer_name ? ` · ${o.buyer_name}` : ''}</p>
      </div>

      {valid && cashDue > 0 && (
        <div className="rounded-2xl border border-amber-400/60 bg-amber-400/10 px-4 py-3">
          <p className="text-lg text-amber-200">💶 На кассе наличными: {euros(cashDue)}</p>
          <p className="text-xs text-zinc-400">
            {o.online_cents ? `Депозит ${euros(o.online_cents)} уже оплачен и входит в цену.` : 'Бронь бесплатная.'} Покажите QR на входе и оплатите остаток.
          </p>
        </div>
      )}

      {valid && (
        <div className="grid sm:grid-cols-2 gap-4">
          {(tickets || []).map((t, i) => (
            <div key={t.code} className="rounded-3xl bg-white text-zinc-900 p-5 text-center space-y-2">
              <p className="text-xs uppercase tracking-wider text-zinc-500">{t.type_name}{t.seats > 1 ? ` · ${t.seats} чел.` : ''}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrs[i]} alt={`QR ${t.code}`} className="mx-auto w-56 h-56" />
              <p className="font-mono text-lg tracking-widest">{t.code}</p>
              {t.checked_in_at && <p className="text-xs text-emerald-700">Вход отмечен</p>}
            </div>
          ))}
        </div>
      )}

      {valid && (
        <div className="flex flex-col sm:flex-row flex-wrap gap-2">
          {tg && <a href={tg} target="_blank" rel="noopener noreferrer" className={`${btn} border-sky-500/50 text-sky-300 hover:border-sky-400`}><Icon name="send" className="az-ii" /> Получить билет в Telegram</a>}
          <a href={cal} target="_blank" rel="noopener noreferrer" className={`${btn} border-zinc-700 text-zinc-300 hover:border-amber-500`}><Icon name="cal" className="az-ii" /> В календарь</a>
          {(invoice || o.cash_invoice_number) && <Link href={`/tickets/order/${token}/factura`} className={`${btn} border-zinc-700 text-zinc-300 hover:border-amber-500`}>🧾 Фактура {invoice || invoiceLabel(o.cash_invoice_series, o.cash_invoice_year, o.cash_invoice_number)}</Link>}
          <Link href={eventPath(e.slug)} className={`${btn} border-zinc-700 text-zinc-300 hover:border-amber-500`}>О мероприятии</Link>
        </div>
      )}
      {!valid && o.rect_number && (
        <Link href={`/tickets/order/${token}/factura`} className="text-xs text-amber-300 underline">🧾 Фактура и фактура на возврат</Link>
      )}

      <div className="text-xs text-zinc-500 space-y-2">
        <p>Сохраните эту страницу в закладки или получите билет в Telegram. Ссылка на неё также есть в чеке Stripe на вашей почте.</p>
        <p>На входе покажите QR-код с экрана. Распечатывать не нужно.</p>
        <p>{e.refund_policy || DEFAULT_REFUND_POLICY} Вопросы: info@azukita.pro</p>
      </div>
    </div>
  )
}

export default function Page(props: Props) {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col">
      <div className="flex-1 w-full max-w-3xl mx-auto px-4 md:px-6 py-8 md:py-12 space-y-6">
        <Link href="/tickets/my" className="text-xs text-zinc-500 hover:text-zinc-300">← Мои билеты</Link>
        <Suspense fallback={<div className="py-20 text-center text-xs uppercase tracking-widest text-zinc-500">Загрузка…</div>}>
          <Order {...props} />
        </Suspense>
      </div>
      <Footer />
    </main>
  )
}
