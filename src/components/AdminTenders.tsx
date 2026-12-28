'use client'

import { toast } from '@/components/ui/Toaster'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  TENDER_COMMISSION_PERCENT,
  TENDER_STATUS_LABELS,
  TENDER_STATUS_STYLES,
  effectiveStatus,
  formatEuro,
  formatEventDate,
  tenderError,
  type Tender,
  type TenderBid,
} from '@/lib/tenders'
import Icon from '@/components/ui/Icon'

interface Row {
  tender: Tender
  clientName: string
  offers: number
  winnerName: string | null
  winnerId: string | null
  price: number | null
  commissionPaid: boolean
}

// Блок «Быстрые тендеры» в админке: все тендеры, выбранные ставки и комиссия 10%.
export default function AdminTenders() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'open' | 'selected'>('all')

  const load = useCallback(async () => {
    await supabase.rpc('quick_tender_close_expired')
    const { data: tenders, error: tErr } = await supabase
      .from('quick_tenders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    if (tErr) {
      setError(tenderError(tErr))
      setLoading(false)
      return
    }
    const list = (tenders || []) as Tender[]
    const ids = list.map((t) => t.id)
    const requestIds = list.map((t) => t.request_id).filter(Boolean) as string[]
    const [contactsRes, bidsRes, crmRes] = await Promise.all([
      ids.length
        ? supabase.from('quick_tender_contacts').select('tender_id, client_name').in('tender_id', ids)
        : Promise.resolve({ data: [] }),
      ids.length
        ? supabase.from('quick_tender_bids').select('id, tender_id, specialist_id, price, status').in('tender_id', ids)
        : Promise.resolve({ data: [] }),
      requestIds.length
        ? supabase.from('request_crm').select('request_id, commission_paid').in('request_id', requestIds)
        : Promise.resolve({ data: [] }),
    ])
    const names: Record<string, string> = {}
    ;((contactsRes.data || []) as { tender_id: string; client_name: string }[]).forEach((c) => (names[c.tender_id] = c.client_name))
    const bids = (bidsRes.data || []) as Pick<TenderBid, 'id' | 'tender_id' | 'specialist_id' | 'price' | 'status'>[]
    const paid: Record<string, boolean> = {}
    ;((crmRes.data || []) as { request_id: string; commission_paid: boolean }[]).forEach(
      (c) => (paid[c.request_id] = c.commission_paid)
    )

    const winnerIds = [...new Set(bids.filter((b) => b.status === 'won').map((b) => b.specialist_id))]
    const specNames: Record<string, string> = {}
    if (winnerIds.length) {
      const { data: profs } = await supabase.from('profiles').select('id, full_name').in('id', winnerIds)
      ;((profs || []) as { id: string; full_name: string | null }[]).forEach((p) => (specNames[p.id] = p.full_name || ''))
    }

    setRows(
      list.map((t) => {
        const tBids = bids.filter((b) => b.tender_id === t.id)
        const won = tBids.find((b) => b.status === 'won')
        return {
          tender: t,
          clientName: names[t.id] || '—',
          offers: tBids.length,
          winnerId: won?.specialist_id || null,
          winnerName: won ? specNames[won.specialist_id] || 'Специалист' : null,
          price: won ? Number(won.price) : null,
          commissionPaid: t.request_id ? Boolean(paid[t.request_id]) : false,
        }
      })
    )
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    // Загрузка после первого рендера (асинхронно, чтобы не обновлять состояние прямо в эффекте)
    const timer = window.setTimeout(load, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const cancel = async (id: string) => {
    if (!window.confirm('Отменить этот тендер? Специалисты больше не смогут откликаться.')) return
    const { error } = await supabase.rpc('quick_tender_cancel', { p_tender_id: id })
    if (error) {
      toast(tenderError(error), true)
      return
    }
    load()
  }

  // Полное удаление тендера вместе с откликами (функция admin_delete_tender в базе)
  const remove = async (r: Row) => {
    const note = r.price !== null ? ' По нему уже выбран исполнитель: заявка в CRM останется.' : ''
    if (!window.confirm(`Удалить тендер «${r.tender.category}» полностью? Отклики специалистов тоже удалятся.${note} Отменить нельзя.`)) return
    const { error } = await supabase.rpc('admin_delete_tender', { p_id: r.tender.id })
    if (error) {
      const notInstalled = /admin_delete_tender/.test(error.message)
      toast(
        'Не получилось удалить тендер: ' +
          (notInstalled ? 'в базе ещё не выполнен SQL-скрипт admin-edit-delete.sql.' : tenderError(error)), true
      )
      return
    }
    setRows((prev) => prev.filter((x) => x.tender.id !== r.tender.id))
  }

  const visible = rows.filter((r) => filter === 'all' || effectiveStatus(r.tender) === filter)
  const selected = rows.filter((r) => r.price !== null)
  const turnover = selected.reduce((s, r) => s + (r.price || 0), 0)
  const commission = (turnover * TENDER_COMMISSION_PERCENT) / 100
  const commissionPaid = selected
    .filter((r) => r.commissionPaid)
    .reduce((s, r) => s + ((r.price || 0) * TENDER_COMMISSION_PERCENT) / 100, 0)

  return (
    <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-6 md:p-8 backdrop-blur-sm space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium"><Icon name="bolt" className="az-ii" /> Быстрые тендеры</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Выбранные тендеры автоматически попадают в CRM заявок с комиссией {TENDER_COMMISSION_PERCENT}% — там же
            отмечайте оплату комиссии.
          </p>
        </div>
        <div className="flex gap-2">
          {(
            [
              ['all', 'Все'],
              ['open', 'Открытые'],
              ['selected', 'Выбранные'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-4 py-2 rounded-full border text-[10px] uppercase tracking-widest transition ${
                filter === id ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500' : 'border-zinc-800 text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['Всего тендеров', String(rows.length)],
          ['Сделок', String(selected.length)],
          ['Сумма сделок', formatEuro(turnover)],
          [`Комиссия ${TENDER_COMMISSION_PERCENT}%`, `${formatEuro(commission)} (получено ${formatEuro(commissionPaid)})`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-zinc-950/60 border border-zinc-800 p-4">
            <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-1">{label}</div>
            <div className="text-sm text-amber-100">{value}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="text-xs uppercase tracking-widest text-zinc-500">Загрузка...</div>
      ) : error ? (
        <div className="text-sm text-red-300">{error}</div>
      ) : visible.length === 0 ? (
        <div className="text-sm text-zinc-500">Тендеров пока нет.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="m-cards w-full text-sm md:min-w-[760px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-widest text-zinc-500 border-b border-zinc-800">
                <th className="py-3 pr-4">Событие</th>
                <th className="py-3 pr-4">Клиент</th>
                <th className="py-3 pr-4">Бюджет</th>
                <th className="py-3 pr-4">Откликов</th>
                <th className="py-3 pr-4">Статус</th>
                <th className="py-3 pr-4">Исполнитель и цена</th>
                <th className="py-3 pr-4">Комиссия</th>
                <th className="py-3" />
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const s = effectiveStatus(r.tender)
                return (
                  <tr key={r.tender.id} className="border-b border-zinc-800/60 align-top">
                    <td data-full="" className="py-3 pr-4">
                      <div className="text-zinc-200">{r.tender.category}</div>
                      <div className="text-xs text-zinc-500">
                        {formatEventDate(r.tender.event_date)} · {r.tender.location}
                      </div>
                    </td>
                    <td data-label="Клиент" className="py-3 pr-4 text-zinc-300">{r.clientName}</td>
                    <td data-label="Бюджет" className="py-3 pr-4 text-zinc-300">{formatEuro(r.tender.budget)}</td>
                    <td data-label="Откликов" className="py-3 pr-4 text-zinc-300">{r.offers}</td>
                    <td data-label="Статус" className="py-3 pr-4">
                      <span className={`inline-block px-2.5 py-1 rounded-full border text-[10px] ${TENDER_STATUS_STYLES[s]}`}>
                        {TENDER_STATUS_LABELS[s]}
                      </span>
                    </td>
                    <td data-label="Исполнитель и цена" className="py-3 pr-4">
                      {r.price !== null ? (
                        <>
                          <Link href={`/specialist/${r.winnerId}`} className="text-zinc-200 hover:text-amber-300">
                            {r.winnerName}
                          </Link>
                          <div className="text-xs text-amber-200">{formatEuro(r.price)}</div>
                        </>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td data-label="Комиссия" className="py-3 pr-4">
                      {r.price !== null ? (
                        <>
                          <div className="text-zinc-200">{formatEuro((r.price * TENDER_COMMISSION_PERCENT) / 100)}</div>
                          <div className={`text-xs ${r.commissionPaid ? 'text-emerald-400' : 'text-zinc-500'}`}>
                            {r.commissionPaid ? 'получена' : 'ожидается'}
                          </div>
                        </>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td data-actions="" className="py-3 text-right whitespace-nowrap space-x-3">
                      <Link href={`/tenders/${r.tender.id}`} className="inline-block py-2 text-xs text-amber-400 hover:text-amber-300">
                        Открыть
                      </Link>
                      {s === 'open' && (
                        <button type="button" onClick={() => cancel(r.tender.id)} className="py-2 text-xs text-zinc-500 hover:text-red-400">
                          Отменить
                        </button>
                      )}
                      <button type="button" onClick={() => remove(r)} className="py-2 text-xs text-red-400/80 hover:text-red-300">
                        Удалить
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
