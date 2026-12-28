'use client'

import { toast } from '@/components/ui/Toaster'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  PK_STATUS_LABEL,
  PK_STATUS_STYLE,
  formatPrice,
  orderHref,
  pkError,
  productHref,
  type PkKind,
  type PkOrder,
  type PkProduct,
  type PkStatus,
} from '@/lib/prokonkurs'

const ADMIN_EMAIL = '13.pogrebnyak@gmail.com'
const STUCK_MS = 48 * 60 * 60 * 1000

export default function AdminProKonkurs() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [orders, setOrders] = useState<PkOrder[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [materials, setMaterials] = useState<Record<string, string>>({})
  const [products, setProducts] = useState<PkProduct[]>([])
  const [kindFilter, setKindFilter] = useState<PkKind | 'all'>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<PkStatus | 'all' | 'stuck' | 'unpaid_commission'>('all')
  const [now, setNow] = useState(0)

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user || user.email !== ADMIN_EMAIL) {
        toast('Доступ запрещен. Только для администратора!', true)
        window.location.href = '/'
        return
      }
      const [ordersRes, profRes, matRes, prodRes] = await Promise.all([
        supabase.from('pk_orders').select('*').order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, full_name'),
        supabase.from('pk_product_materials').select('product_id, material_url'),
        supabase.from('pk_products').select('*').order('created_at', { ascending: false }),
      ])
      setNow(Date.now())
      if (ordersRes.error) setError(pkError(ordersRes.error))
      setOrders((ordersRes.data || []) as PkOrder[])
      const n: Record<string, string> = {}
      ;(profRes.data || []).forEach((p: { id: string; full_name: string | null }) => (n[p.id] = p.full_name || ''))
      setNames(n)
      const m: Record<string, string> = {}
      ;(matRes.data || []).forEach((r: { product_id: string; material_url: string }) => (m[r.product_id] = r.material_url))
      setMaterials(m)
      setProducts((prodRes.data || []) as PkProduct[])
      setLoading(false)
    }
    load()
  }, [supabase])

  const isStuck = (o: PkOrder) =>
    o.status === 'payment_sent' && !!o.payment_sent_at && now - new Date(o.payment_sent_at).getTime() > STUCK_MS
  const commission = (o: PkOrder) => (Number(o.price) * Number(o.commission_percent)) / 100

  const kindOf = (k: PkKind | undefined) => k ?? 'konkurs'
  const kindOrders = orders.filter((o) => kindFilter === 'all' || kindOf(o.product_kind) === kindFilter)
  const kindProducts = products.filter((p) => kindFilter === 'all' || kindOf(p.kind) === kindFilter)
  const paid = kindOrders.filter((o) => o.status === 'paid')
  const turnover = paid.reduce((s, o) => s + Number(o.price), 0)
  const commissionTotal = paid.reduce((s, o) => s + commission(o), 0)
  const commissionDue = paid.filter((o) => !o.commission_paid).reduce((s, o) => s + commission(o), 0)
  const stuckCount = kindOrders.filter(isStuck).length

  const visible = kindOrders.filter((o) =>
    filter === 'all'
      ? true
      : filter === 'stuck'
        ? isStuck(o)
        : filter === 'unpaid_commission'
          ? o.status === 'paid' && !o.commission_paid
          : o.status === filter
  )

  const toggleCommission = async (o: PkOrder) => {
    const value = !o.commission_paid
    const patch = { commission_paid: value, commission_paid_at: value ? new Date().toISOString() : null }
    const { error } = await supabase.from('pk_orders').update(patch).eq('id', o.id)
    if (error) return toast(pkError(error), true)
    setOrders((prev) => prev.map((x) => (x.id === o.id ? { ...x, ...patch } : x)))
  }

  const toggleProduct = async (p: PkProduct) => {
    const { error } = await supabase.from('pk_products').update({ is_active: !p.is_active }).eq('id', p.id)
    if (error) return toast(pkError(error), true)
    setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, is_active: !p.is_active } : x)))
  }

  const saveNote = async (o: PkOrder, note: string) => {
    if ((o.admin_note || '') === note) return
    const { error } = await supabase.from('pk_orders').update({ admin_note: note || null }).eq('id', o.id)
    if (error) return toast(pkError(error), true)
    setOrders((prev) => prev.map((x) => (x.id === o.id ? { ...x, admin_note: note || null } : x)))
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка...
      </div>
    )
  }

  const chip = (key: typeof filter, label: string) => (
    <button
      type="button"
      onClick={() => setFilter(key)}
      className={`px-4 py-2 text-[10px] uppercase tracking-widest rounded-full border transition ${
        filter === key ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500' : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-amber-500/50'
      }`}
    >
      {label}
    </button>
  )

  const stat = (label: string, value: string, accent = 'text-amber-200') => (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="text-[10px] uppercase tracking-widest text-zinc-500">{label}</div>
      <div className={`text-2xl font-light mt-1 ${accent}`}>{value}</div>
    </div>
  )

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-6 md:p-12">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-zinc-800 pb-6 gap-4">
          <div>
            <h1 className="text-2xl font-light tracking-wide text-amber-100">AZUKITA Digital и Академия: заказы</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">Сделки, ссылки и комиссия 10%</p>
          </div>
          <div className="flex gap-3">
            <Link href="/admin/crm" className="px-5 py-2.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-full text-xs uppercase tracking-wider text-zinc-300">
              CRM заявок
            </Link>
            <Link href="/admin" className="px-5 py-2.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-full text-xs uppercase tracking-wider text-zinc-300">
              ← Админка
            </Link>
          </div>
        </div>

        {error && <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">{error}</div>}

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', 'Всё'],
              ['konkurs', '🎲 Digital'],
              ['course', '🎓 Курсы'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`px-5 py-2.5 text-xs uppercase tracking-widest rounded-full border transition ${
                kindFilter === k ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500' : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {stat(kindFilter === 'course' ? 'Курсов' : 'Товаров', String(kindProducts.length))}
          {stat('Оплаченных заказов', String(paid.length))}
          {stat('Оборот', formatPrice(turnover))}
          {stat('Комиссия всего', formatPrice(commissionTotal))}
          {stat('Комиссия к получению', formatPrice(commissionDue), commissionDue > 0 ? 'text-red-300' : 'text-emerald-300')}
        </div>

        {stuckCount > 0 && (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
            ⚠️ {stuckCount} заказ(ов): покупатель отметил оплату больше 48 часов назад, а продавец не подтвердил.
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {chip('all', `Все (${kindOrders.length})`)}
          {chip('stuck', `Зависли >48ч (${stuckCount})`)}
          {chip('unpaid_commission', 'Комиссия не оплачена')}
          {(Object.keys(PK_STATUS_LABEL) as PkStatus[]).map((s) => chip(s, PK_STATUS_LABEL[s]))}
        </div>

        <div className="space-y-3">
          {visible.length === 0 && <p className="text-sm text-zinc-500">Заказов нет.</p>}
          {visible.map((o) => (
            <div
              key={o.id}
              className={`rounded-2xl border p-5 space-y-3 ${isStuck(o) ? 'border-red-500/60 bg-red-500/5' : 'border-zinc-800 bg-zinc-900/60'}`}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1">
                  <Link href={orderHref(o.product_kind, o.id)} className="text-amber-100 hover:text-amber-300">
                    {o.product_kind === 'course' ? '🎓 ' : '🎲 '}
                    {o.product_title}
                  </Link>
                  <div className="text-xs text-zinc-400">
                    Покупатель: {names[o.buyer_id] || o.buyer_id.slice(0, 8)} · Продавец: {names[o.seller_id] || o.seller_id.slice(0, 8)}
                  </div>
                  <div className="text-xs text-zinc-500">
                    Создан {new Date(o.created_at).toLocaleString('ru-RU')}
                    {o.payment_sent_at && ` · «Я оплатил» ${new Date(o.payment_sent_at).toLocaleString('ru-RU')}`}
                    {o.paid_at && ` · подтверждён ${new Date(o.paid_at).toLocaleString('ru-RU')}`}
                  </div>
                  {materials[o.product_id] && (
                    <a href={materials[o.product_id]} target="_blank" rel="noopener noreferrer" className="block text-xs text-sky-300 break-all underline underline-offset-4">
                      {materials[o.product_id]}
                    </a>
                  )}
                </div>
                <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
                  <span className="text-amber-300">{formatPrice(o.price, o.currency)}</span>
                  <span className={`text-[10px] uppercase tracking-widest px-3 py-1 rounded-full border ${PK_STATUS_STYLE[o.status]}`}>
                    {PK_STATUS_LABEL[o.status]}
                  </span>
                  {o.status === 'paid' && (
                    <button
                      type="button"
                      onClick={() => toggleCommission(o)}
                      className={`text-[10px] uppercase tracking-widest px-3 py-1 rounded-full border ${
                        o.commission_paid ? 'text-emerald-300 border-emerald-500/40' : 'text-red-300 border-red-500/40'
                      }`}
                    >
                      Комиссия {formatPrice(commission(o), o.currency)}: {o.commission_paid ? 'получена ✓' : 'не получена'}
                    </button>
                  )}
                </div>
              </div>
              <input
                defaultValue={o.admin_note || ''}
                onBlur={(e) => saveNote(o, e.target.value.trim())}
                placeholder="Заметка (видна только вам)"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-xs text-zinc-300 focus:outline-none focus:border-amber-500/50"
              />
            </div>
          ))}
        </div>

        {/* Все товары и курсы: можно скрыть из каталога */}
        <div className="space-y-3 pt-6 border-t border-zinc-800">
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">
            {kindFilter === 'course' ? 'Все курсы' : kindFilter === 'konkurs' ? 'Все товары Digital' : 'Все товары и курсы'} ({kindProducts.length})
          </h2>
          {kindProducts.length === 0 && <p className="text-sm text-zinc-500">Пока ничего нет.</p>}
          {kindProducts.map((p) => (
            <div
              key={p.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <div className="min-w-0">
                <Link href={productHref(p.kind, p.id)} className="text-amber-100 hover:text-amber-300 break-words">
                  {p.kind === 'course' ? '🎓 ' : '🎲 '}
                  {p.title}
                </Link>
                <div className="text-xs text-zinc-500 mt-1">
                  {names[p.seller_id] || p.seller_id.slice(0, 8)} · {p.category} · {p.format}
                  {p.city ? ` · ${p.city}` : ''} · {formatPrice(p.price, p.currency)} ·{' '}
                  {p.is_active ? <span className="text-emerald-400">в каталоге</span> : <span className="text-red-300">скрыт</span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleProduct(p)}
                className="shrink-0 px-4 py-2 rounded-full border border-zinc-700 text-[10px] uppercase tracking-widest text-zinc-300 hover:border-amber-500/50"
              >
                {p.is_active ? 'Скрыть' : 'Показать'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
