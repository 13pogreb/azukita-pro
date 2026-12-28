'use client'

// Админка → Реферальные ссылки: кто из специалистов сколько переходов и клиентов привёл.
// Данные: функция admin_referral_stats() (supabase/referral-stats.sql).
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import Icon from '@/components/ui/Icon'

type Row = {
  specialist_id: string
  full_name: string | null
  category: string | null
  clicks: number
  clicks_30d: number
  clients: number
  clients_30d: number
  requests: number
  completed: number
  turnover: number
  last_client_at: string | null
}

const n = (v: unknown) => Number(v || 0)
const euro = (v: number) => `${v.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} €`

export default function AdminReferralsPage() {
  const { loading, user } = useCurrentUser()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    if (!user?.is_admin) return
    const load = async () => {
      const { data, error } = await getSupabase().rpc('admin_referral_stats')
      if (error) {
        setMissing(true)
        return
      }
      setRows(
        ((data || []) as Row[]).map((r) => ({
          ...r,
          clicks: n(r.clicks),
          clicks_30d: n(r.clicks_30d),
          clients: n(r.clients),
          clients_30d: n(r.clients_30d),
          requests: n(r.requests),
          completed: n(r.completed),
          turnover: n(r.turnover),
        }))
      )
    }
    void load()
  }, [user])

  const total = useMemo(() => {
    const t = { clicks: 0, clicks_30d: 0, clients: 0, clients_30d: 0, requests: 0, completed: 0, turnover: 0 }
    for (const r of rows || []) {
      t.clicks += r.clicks
      t.clicks_30d += r.clicks_30d
      t.clients += r.clients
      t.clients_30d += r.clients_30d
      t.requests += r.requests
      t.completed += r.completed
      t.turnover += r.turnover
    }
    return t
  }, [rows])

  if (loading) return <div className="min-h-screen flex items-center justify-center text-zinc-500 text-xs uppercase tracking-widest">Загрузка...</div>
  if (!user?.is_admin)
    return <div className="min-h-screen flex items-center justify-center text-zinc-400 text-sm">Только для администратора.</div>

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-zinc-800 pb-5">
          <div>
            <h1 className="text-2xl font-light tracking-wide text-amber-100"><Icon name="friends" className="az-ii" /> Реферальные ссылки</h1>
            <p className="text-xs text-zinc-400 uppercase tracking-widest mt-1">Кто сколько людей привёл на сайт</p>
          </div>
          <Link href="/admin" className="text-xs text-zinc-500 hover:text-amber-300 uppercase tracking-widest">
            ← В админку
          </Link>
        </div>

        {missing ? (
          <div className="rounded-3xl border border-amber-500/30 bg-zinc-900/60 p-6 text-sm text-zinc-300">
            Статистика ещё не подключена. Запустите в Supabase → SQL Editor файл <code>supabase/referral-stats.sql</code>.
          </div>
        ) : !rows ? (
          <div className="text-zinc-500 text-xs uppercase tracking-widest">Загрузка...</div>
        ) : (
          <>
            {/* Итоги */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ['Переходов по ссылкам', total.clicks, `за 30 дней: ${total.clicks_30d}`],
                ['Пришло клиентов', total.clients, `за 30 дней: ${total.clients_30d}`],
                ['Их заявок', total.requests, `выполнено: ${total.completed}`],
                ['Оборот с ними', euro(total.turnover), 'без комиссии сайта'],
              ].map(([label, value, hint]) => (
                <div key={String(label)} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-1">
                  <div className="text-[10px] uppercase tracking-widest text-zinc-500">{label}</div>
                  <div className="text-2xl text-amber-100 font-light">{value}</div>
                  <div className="text-[11px] text-zinc-500">{hint}</div>
                </div>
              ))}
            </div>

            {rows.length === 0 ? (
              <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 text-sm text-zinc-400">
                Пока никто не переходил по ссылкам специалистов.
              </div>
            ) : (
              <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-4 md:p-6 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-[10px] uppercase tracking-widest text-zinc-500 text-left">
                    <tr className="border-b border-zinc-800">
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">Специалист</th>
                      <th className="py-2 pr-3 text-right">Переходы</th>
                      <th className="py-2 pr-3 text-right">Клиенты</th>
                      <th className="py-2 pr-3 text-right">Конверсия</th>
                      <th className="py-2 pr-3 text-right">Заявки</th>
                      <th className="py-2 pr-3 text-right">Выполнено</th>
                      <th className="py-2 pr-3 text-right">Оборот</th>
                      <th className="py-2 text-right">Последний клиент</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                    {rows.map((r, i) => (
                      <tr key={r.specialist_id}>
                        <td className="py-3 pr-3 text-zinc-500">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</td>
                        <td className="py-3 pr-3">
                          <Link href={`/specialist/${r.specialist_id}`} className="text-amber-100 hover:text-amber-300">
                            {r.full_name || 'Без имени'}
                          </Link>
                          {r.category && <div className="text-[11px] text-zinc-500">{r.category}</div>}
                        </td>
                        <td className="py-3 pr-3 text-right">
                          {r.clicks}
                          <div className="text-[11px] text-zinc-500">30 дн: {r.clicks_30d}</div>
                        </td>
                        <td className="py-3 pr-3 text-right text-emerald-300">
                          {r.clients}
                          <div className="text-[11px] text-zinc-500">30 дн: {r.clients_30d}</div>
                        </td>
                        <td className="py-3 pr-3 text-right">{r.clicks ? `${Math.round((r.clients / r.clicks) * 100)}%` : '—'}</td>
                        <td className="py-3 pr-3 text-right">{r.requests}</td>
                        <td className="py-3 pr-3 text-right">{r.completed}</td>
                        <td className="py-3 pr-3 text-right">{euro(r.turnover)}</td>
                        <td className="py-3 text-right text-xs text-zinc-500">
                          {r.last_client_at ? new Date(r.last_client_at).toLocaleDateString('ru-RU') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-[11px] text-zinc-500">
              Переход считается, когда кто-то открыл ссылку специалиста (повторные открытия в том же браузере не
              считаются). Клиент считается, когда он впервые зарегистрировался по ссылке. Сколько раз специалист
              отправил ссылку, сайт узнать не может: она уходит через WhatsApp, Instagram и т. п.
            </p>
          </>
        )}
      </div>
    </main>
  )
}
