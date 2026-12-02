'use client'

import { createBrowserClient } from '@supabase/ssr'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toJpeg, uploadImage } from '@/lib/uploadImage'
import {
  PK_CATEGORIES,
  PK_FORMATS,
  PK_STATUS_LABEL,
  PK_STATUS_STYLE,
  formatPrice,
  pkError,
  type PkOrder,
  type PkProduct,
} from '@/lib/prokonkurs'

type Tab = 'purchases' | 'sales' | 'products'

interface FormState {
  id: string | null
  title: string
  category: string
  format: string
  price: string
  short_description: string
  description: string
  preview_image_url: string
  material_url: string
  is_active: boolean
}

const EMPTY_FORM: FormState = {
  id: null,
  title: '',
  category: PK_CATEGORIES[0],
  format: PK_FORMATS[0],
  price: '',
  short_description: '',
  description: '',
  preview_image_url: '',
  material_url: '',
  is_active: true,
}

const input =
  'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50'

function OrderRow({ o, who }: { o: PkOrder; who: string }) {
  return (
    <Link
      href={`/prokonkurs/order/${o.id}`}
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 hover:border-amber-500/40 transition"
    >
      <div>
        <div className="text-amber-100">{o.product_title}</div>
        <div className="text-xs text-zinc-500 mt-1">
          {who} · {new Date(o.created_at).toLocaleDateString('ru-RU')}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-amber-300">{formatPrice(o.price, o.currency)}</span>
        <span className={`text-[10px] uppercase tracking-widest px-3 py-1 rounded-full border ${PK_STATUS_STYLE[o.status]}`}>
          {PK_STATUS_LABEL[o.status]}
        </span>
      </div>
    </Link>
  )
}

export default function MyProKonkurs() {
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [userId, setUserId] = useState<string | null>(null)
  const [isSpecialist, setIsSpecialist] = useState(false)
  const [tab, setTab] = useState<Tab>('purchases')
  const [purchases, setPurchases] = useState<PkOrder[]>([])
  const [sales, setSales] = useState<PkOrder[]>([])
  const [products, setProducts] = useState<PkProduct[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState<FormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const load = useCallback(
    async (uid: string) => {
      const [ordersRes, productsRes] = await Promise.all([
        supabase.from('pk_orders').select('*').or(`buyer_id.eq.${uid},seller_id.eq.${uid}`).order('created_at', { ascending: false }),
        supabase.from('pk_products').select('*').eq('seller_id', uid).order('created_at', { ascending: false }),
      ])
      if (ordersRes.error) {
        setError(pkError(ordersRes.error))
        return
      }
      const orders = (ordersRes.data || []) as PkOrder[]
      setPurchases(orders.filter((o) => o.buyer_id === uid))
      setSales(orders.filter((o) => o.seller_id === uid))
      setProducts((productsRes.data || []) as PkProduct[])
      const ids = [...new Set(orders.flatMap((o) => [o.buyer_id, o.seller_id]))]
      if (ids.length) {
        const { data: profs } = await supabase.from('profiles').select('id, full_name').in('id', ids)
        const map: Record<string, string> = {}
        ;(profs || []).forEach((p: { id: string; full_name: string | null }) => (map[p.id] = p.full_name || ''))
        setNames(map)
      }
    },
    [supabase]
  )

  useEffect(() => {
    const init = async () => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) {
        window.location.href = '/auth'
        return
      }
      setUserId(auth.user.id)
      const { data: prof } = await supabase.from('profiles').select('role').eq('id', auth.user.id).maybeSingle()
      const spec = prof?.role === 'specialist'
      setIsSpecialist(spec)
      await load(auth.user.id)
      setLoading(false)
    }
    init()
  }, [supabase, load])

  const editProduct = async (p: PkProduct) => {
    const { data: mat } = await supabase.from('pk_product_materials').select('material_url').eq('product_id', p.id).maybeSingle()
    setForm({
      id: p.id,
      title: p.title,
      category: p.category,
      format: p.format,
      price: String(p.price),
      short_description: p.short_description || '',
      description: p.description || '',
      preview_image_url: p.preview_image_url || '',
      material_url: mat?.material_url || '',
      is_active: p.is_active,
    })
  }

  const uploadCover = async (file: File) => {
    if (!userId) return
    setUploading(true)
    try {
      // Хранилище обложек принимает только JPEG, поэтому PNG/WebP и т.п. сначала переводим в JPEG
      const url = await uploadImage(supabase, 'portfolio', await toJpeg(file), userId)
      setForm((f) => (f ? { ...f, preview_image_url: url } : f))
    } catch (e) {
      alert('Не удалось загрузить обложку: ' + (e as Error).message)
    }
    setUploading(false)
  }

  const save = async () => {
    if (!form || !userId) return
    const price = Number(form.price.replace(',', '.'))
    if (form.title.trim().length < 3) return alert('Введите название (минимум 3 символа)')
    if (!Number.isFinite(price) || price < 0) return alert('Введите цену числом')
    if (!/^https?:\/\//i.test(form.material_url.trim()))
      return alert('Ссылка на Google Диск обязательна и должна начинаться с https://')
    setSaving(true)
    const { error } = await supabase.rpc('pk_save_product', {
      p_id: form.id,
      p_title: form.title.trim(),
      p_category: form.category,
      p_format: form.format,
      p_price: price,
      p_short_description: form.short_description.trim() || null,
      p_description: form.description.trim() || null,
      p_preview_image_url: form.preview_image_url || null,
      p_material_url: form.material_url.trim(),
      p_is_active: form.is_active,
    })
    setSaving(false)
    if (error) return alert(pkError(error))
    setForm(null)
    await load(userId)
  }

  const toggleActive = async (p: PkProduct) => {
    const { error } = await supabase.from('pk_products').update({ is_active: !p.is_active }).eq('id', p.id)
    if (error) return alert(pkError(error))
    if (userId) await load(userId)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка...
      </div>
    )
  }

  const awaiting = sales.filter((o) => o.status === 'payment_sent').length
  const tabBtn = (t: Tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(t)}
      className={`px-5 py-2.5 text-[10px] uppercase tracking-widest rounded-full border transition ${
        tab === t ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500' : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-amber-500/50'
      }`}
    >
      {label}
    </button>
  )

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-6 md:p-12">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link href="/prokonkurs" className="inline-block py-3 -my-3 text-xs uppercase tracking-widest text-zinc-400 hover:text-amber-400 transition">
            ← Каталог ProKonkurs
          </Link>
          <Link href="/dashboard" className="inline-block py-3 -my-3 text-xs uppercase tracking-widest text-zinc-400 hover:text-amber-400 transition">
            Личный кабинет →
          </Link>
        </div>
        <h1 className="text-3xl font-light text-amber-100">Мой ProKonkurs</h1>

        {error && <div className="text-red-400 text-sm">{error}</div>}

        <div className="flex flex-wrap gap-2">
          {tabBtn('purchases', `Мои покупки (${purchases.length})`)}
          {(isSpecialist || sales.length > 0) && tabBtn('sales', `Мои продажи (${sales.length})${awaiting ? ' · ждут ' + awaiting : ''}`)}
          {isSpecialist && tabBtn('products', `Мои товары (${products.length})`)}
        </div>

        {tab === 'purchases' && (
          <div className="space-y-3">
            {purchases.length === 0 ? (
              <p className="text-sm text-zinc-500">
                Покупок пока нет.{' '}
                <Link href="/prokonkurs" className="text-amber-300 underline underline-offset-4">
                  Перейти в каталог
                </Link>
              </p>
            ) : (
              purchases.map((o) => <OrderRow key={o.id} o={o} who={`Продавец: ${names[o.seller_id] || 'Специалист'}`} />)
            )}
          </div>
        )}

        {tab === 'sales' && (
          <div className="space-y-3">
            {awaiting > 0 && (
              <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-4 text-sm text-sky-200">
                {awaiting} заказ(ов) ждут, пока вы подтвердите оплату. Откройте заказ и нажмите «Оплата получена».
              </div>
            )}
            {sales.length === 0 ? (
              <p className="text-sm text-zinc-500">Продаж пока нет.</p>
            ) : (
              sales.map((o) => <OrderRow key={o.id} o={o} who={`Покупатель: ${names[o.buyer_id] || 'Клиент'}`} />)
            )}
          </div>
        )}

        {tab === 'products' && isSpecialist && (
          <div className="space-y-4">
            {!form && (
              <button
                type="button"
                onClick={() => setForm({ ...EMPTY_FORM })}
                className="px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest"
              >
                + Добавить конкурс
              </button>
            )}

            {form && (
              <div className="rounded-3xl border border-amber-500/30 bg-zinc-900/60 p-6 space-y-4">
                <h2 className="text-lg text-amber-100">{form.id ? 'Редактировать товар' : 'Новый товар'}</h2>
                <input className={input} placeholder="Название *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <div className="grid sm:grid-cols-3 gap-3">
                  <select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    {PK_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <select className={input} value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>
                    {PK_FORMATS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    className={input}
                    inputMode="decimal"
                    placeholder="Цена, € *"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
                <input
                  className={input}
                  placeholder="Коротко: что это и для кого (видно в каталоге)"
                  value={form.short_description}
                  onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                />
                <textarea
                  className={`${input} min-h-[140px]`}
                  placeholder="Подробное описание: что входит, сколько участников, сколько длится, что нужно для проведения"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
                <div className="space-y-2">
                  <label className="text-xs uppercase tracking-widest text-zinc-500">Обложка</label>
                  <div className="flex items-center gap-4">
                    {form.preview_image_url && (
                      <img src={form.preview_image_url} alt="" className="w-28 h-20 object-cover rounded-xl border border-zinc-800" />
                    )}
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) uploadCover(f)
                        e.target.value = ''
                      }}
                      className="text-xs text-zinc-400"
                    />
                    {uploading && <span className="text-xs text-zinc-500">Загрузка...</span>}
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-xs uppercase tracking-widest text-amber-400">Ссылка на материал (Google Диск) *</label>
                  <input
                    className={input}
                    placeholder="https://drive.google.com/..."
                    value={form.material_url}
                    onChange={(e) => setForm({ ...form, material_url: e.target.value })}
                  />
                  <p className="text-xs text-zinc-500">
                    Загрузите материалы на <b>свой</b> Google Диск и откройте доступ «всем, у кого есть ссылка». Эту
                    ссылку видите только вы и администратор. Покупатель получит её сразу, как вы нажмёте «Оплата получена».
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm text-zinc-300">
                  <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                  Показывать в каталоге
                </label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={save}
                    disabled={saving || uploading}
                    className="px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold text-xs uppercase tracking-widest"
                  >
                    {saving ? 'Сохраняем...' : 'Сохранить'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm(null)}
                    className="px-6 py-3 rounded-full border border-zinc-700 text-zinc-400 text-xs uppercase tracking-widest"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}

            {products.map((p) => (
              <div
                key={p.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5"
              >
                <div>
                  <Link href={`/prokonkurs/${p.id}`} className="text-amber-100 hover:text-amber-300">
                    {p.title}
                  </Link>
                  <div className="text-xs text-zinc-500 mt-1">
                    {p.category} · {p.format} · {formatPrice(p.price, p.currency)} · {p.is_active ? 'в каталоге' : 'скрыт'}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => editProduct(p)}
                    className="px-4 py-2 rounded-full border border-zinc-700 text-[10px] uppercase tracking-widest text-zinc-300 hover:border-amber-500/50"
                  >
                    Изменить
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(p)}
                    className="px-4 py-2 rounded-full border border-zinc-700 text-[10px] uppercase tracking-widest text-zinc-300 hover:border-amber-500/50"
                  >
                    {p.is_active ? 'Скрыть' : 'Показать'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
