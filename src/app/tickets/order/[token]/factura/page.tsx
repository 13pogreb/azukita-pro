import type { Metadata } from 'next'
import { Suspense } from 'react'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { adminDb } from '@/lib/server/telegram'
import { loadTicketEvent } from '@/lib/server/tickets'
import { BUSINESS } from '@/lib/business'
import { eurosExact, invoiceLabel, splitVat, type OrderItem } from '@/lib/tickets'
import PrintButton from './PrintButton'

export const metadata: Metadata = { title: 'Factura — AZUKITA Tickets', robots: { index: false, follow: false } }

type Props = { params: Promise<{ token: string }> }

const fecha = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso)) : ''

interface Doc {
  title: string
  number: string
  date: string
  sign: 1 | -1
  note?: string
  /** Сумма документа с IVA (центы) */
  amount: number
  /** null — по строкам билетов; иначе одна строка с этим текстом */
  concept: string | null
}

async function Invoices({ params }: Props) {
  await connection()
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token) || !process.env.SUPABASE_SERVICE_ROLE_KEY) notFound()
  const db = adminDb()
  const { data: o } = await db.from('ticket_orders').select('*').eq('token', token).maybeSingle()
  const number = o && invoiceLabel(o.invoice_series, o.invoice_year, o.invoice_number)
  const cashNumber = o && invoiceLabel(o.cash_invoice_series, o.cash_invoice_year, o.cash_invoice_number)
  if (!o || (!number && !cashNumber)) notFound()
  const e = await loadTicketEvent(db, o.event_id)
  const full = Boolean(o.company_nif)
  const title = full ? 'FACTURA' : 'FACTURA SIMPLIFICADA'
  const items = (o.items || []) as OrderItem[]
  const summary = `${e?.title || 'Evento'}${e ? ` (${fecha(e.starts_at)})` : ''}: ${items.map((i) => `${i.name} × ${i.qty}`).join(', ')}`
  const online: number = o.online_cents ?? o.amount_cents
  const docs: Doc[] = []
  if (number) {
    const partial = online !== o.amount_cents
    docs.push({
      title,
      number,
      date: fecha(o.invoice_issued_at || o.paid_at),
      sign: 1,
      amount: online,
      concept: partial ? `Anticipo (depósito de reserva) a cuenta de entradas — ${summary}` : null,
    })
    const rect = invoiceLabel('R', o.rect_year, o.rect_number)
    if (rect) {
      docs.push({
        title: 'FACTURA RECTIFICATIVA',
        number: rect,
        date: fecha(o.rect_issued_at),
        sign: -1,
        amount: online,
        concept: partial ? `Devolución del anticipo — ${summary}` : null,
        note: `Rectifica la factura ${number} de ${docs[0].date}. Motivo: devolución del importe íntegro (art. 15 RD 1619/2012).`,
      })
    }
  }
  if (cashNumber) {
    const partial = o.cash_due_cents !== o.amount_cents
    docs.push({
      title,
      number: cashNumber,
      date: fecha(o.cash_invoice_issued_at),
      sign: 1,
      amount: o.cash_due_cents,
      concept: partial ? `Resto del precio de entradas, pagado en efectivo — ${summary}${number ? ` (anticipo: factura ${number})` : ''}` : null,
      note: 'Pago en efectivo en taquilla.',
    })
  }

  return (
    <div className="space-y-10">
      {docs.map((d) => (
        <section key={d.number} className="bg-white text-zinc-900 rounded-xl p-8 space-y-6 print:rounded-none print:p-0 break-after-page">
          <div className="flex justify-between gap-6 flex-wrap">
            <div>
              <h1 className="text-xl font-bold">{d.title}</h1>
              <p className="text-sm">Nº {d.number}</p>
              <p className="text-sm">Fecha de expedición: {d.date}</p>
              {o.paid_at && !d.note?.includes('efectivo') && <p className="text-sm">Fecha de la operación: {fecha(o.paid_at)}</p>}
            </div>
            <div className="text-sm text-right">
              <p className="font-semibold">{BUSINESS.legalName}</p>
              <p>{BUSINESS.tradeName}</p>
              <p>NIF: {BUSINESS.taxId}</p>
              <p className="max-w-xs">{BUSINESS.address}</p>
              <p>{BUSINESS.email}</p>
            </div>
          </div>
          {full && (
            <div className="text-sm">
              <p className="font-semibold">Destinatario</p>
              <p>{o.company_name}</p>
              <p>NIF: {o.company_nif}</p>
              <p>{o.company_address}</p>
            </div>
          )}
          {d.note && <p className="text-sm">{d.note}</p>}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-300 text-left">
                <th className="py-2">Concepto</th>
                <th className="py-2 text-right">Cant.</th>
                <th className="py-2 text-right">Precio (IVA incl.)</th>
                <th className="py-2 text-right">Importe</th>
              </tr>
            </thead>
            <tbody>
              {d.concept && (
                <tr className="border-b border-zinc-100">
                  <td className="py-2">{d.concept}</td>
                  <td className="py-2 text-right">{d.sign}</td>
                  <td className="py-2 text-right">{eurosExact(d.amount)}</td>
                  <td className="py-2 text-right">{eurosExact(d.sign * d.amount)}</td>
                </tr>
              )}
              {!d.concept && items.map((it) => (
                <tr key={it.type_id} className="border-b border-zinc-100">
                  <td className="py-2">Entrada: {e?.title || 'Evento'} — {it.name}{e ? ` (${fecha(e.starts_at)})` : ''}</td>
                  <td className="py-2 text-right">{d.sign * it.qty}</td>
                  <td className="py-2 text-right">{eurosExact(it.price_cents)}</td>
                  <td className="py-2 text-right">{eurosExact(d.sign * it.qty * it.price_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-sm ml-auto w-full max-w-xs space-y-1">
            <p className="flex justify-between"><span>Base imponible</span><span>{eurosExact(d.sign * splitVat(d.amount, o.vat_rate).base)}</span></p>
            <p className="flex justify-between"><span>IVA {o.vat_rate}%</span><span>{eurosExact(d.sign * splitVat(d.amount, o.vat_rate).vat)}</span></p>
            <p className="flex justify-between font-bold border-t border-zinc-300 pt-1"><span>Total</span><span>{eurosExact(d.sign * d.amount)}</span></p>
          </div>
          {!full && <p className="text-xs text-zinc-500">Tipo impositivo aplicado: {o.vat_rate}% (IVA incluido).</p>}
          {!d.note?.includes('efectivo') && <p className="text-xs text-zinc-500">Pago con tarjeta mediante Stripe.</p>}
        </section>
      ))}
      <PrintButton />
    </div>
  )
}

export default function Page(props: Props) {
  return (
    <main className="min-h-screen bg-zinc-200 print:bg-white py-8 px-4">
      <div className="max-w-3xl mx-auto">
        <Suspense fallback={<p className="text-center text-sm text-zinc-600">Cargando…</p>}>
          <Invoices {...props} />
        </Suspense>
      </div>
    </main>
  )
}
