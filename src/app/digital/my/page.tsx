'use client'

import { toast } from '@/components/ui/Toaster'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { toJpeg, uploadImage } from '@/lib/uploadImage'
import {
  COURSE_DIRECTIONS,
  COURSE_FORMATS,
  PK_CATEGORIES,
  PK_FORMATS,
  PK_STATUS_LABEL,
  PK_STATUS_STYLE,
  formatPrice,
  orderHref,
  pkError,
  productHref,
  type PkKind,
  type PkOrder,
  type PkProduct,
} from '@/lib/prokonkurs'
import { DEFAULT_GOOGLE_CATEGORY, GOOGLE_CATEGORIES, VAT_RATE, digitalPrice } from '@/lib/digitalShop'
import Icon from '@/components/ui/Icon'

type Tab = 'purchases' | 'sales' | 'products'

interface FormState {
  id: string | null
  title: string
  category: string
  format: string
  city: string
  price: string
  short_description: string
  description: string
  preview_image_url: string
  material_url: string
  is_active: boolean
  // Только для AZUKITA Digital (Google Merchant Center)
  brand: string
  google_product_category: string
  system_requirements: string
  gallery_urls: string[]
}

const emptyForm = (kind: PkKind): FormState => ({
  id: null,
  title: '',
  category: kind === 'course' ? COURSE_DIRECTIONS[0] : PK_CATEGORIES[0],
  format: kind === 'course' ? COURSE_FORMATS[0] : PK_FORMATS[0],
  city: '',
  price: '',
  short_description: '',
  description: '',
  preview_image_url: '',
  material_url: '',
  is_active: true,
  brand: 'AZUKITA PRO',
  google_product_category: DEFAULT_GOOGLE_CATEGORY,
  system_requirements: '',
  gallery_urls: [],
})

const input =
  'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50'

function OrderRow({ o, who }: { o: PkOrder; who: string }) {
  return (
    <Link
      href={orderHref(o.product_kind, o.id)}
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

// Одна страница для двух разделов: /digital/my (конкурсы) и /courses/my (курсы «Обучения»)
export default function MyProKonkurs() {
  const pathname = usePathname()
  const kind: PkKind = pathname?.startsWith('/courses') ? 'course' : 'konkurs'
  const isCourse = kind === 'course'
  const base = isCourse ? '/courses' : '/digital'
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [userId, setUserId] = useState<string | null>(null)
  const [isSpecialist, setIsSpecialist] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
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
        supabase.from('pk_products').select('*').eq('seller_id', uid).eq('kind', kind).order('created_at', { ascending: false }),
      ])
      if (ordersRes.error) {
        setError(pkError(ordersRes.error))
        return
      }
      const orders = ((ordersRes.data || []) as PkOrder[]).filter((o) => (o.product_kind ?? 'konkurs') === kind)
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
    [supabase, kind]
  )

  useEffect(() => {
    const init = async () => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) {
        window.location.href = '/auth'
        return
      }
      setUserId(auth.user.id)
      const { data: prof } = await supabase.from('profiles').select('role, is_admin').eq('id', auth.user.id).maybeSingle()
      const spec = prof?.role === 'specialist'
      setIsSpecialist(spec)
      setIsAdmin(Boolean(prof?.is_admin))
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
      city: p.city || '',
      price: p.kind === 'course' && Number(p.price) < 0.01 ? '' : String(p.price),
      short_description: p.short_description || '',
      description: p.description || '',
      preview_image_url: p.preview_image_url || '',
      material_url: mat?.material_url || '',
      is_active: p.is_active,
      brand: p.brand || 'AZUKITA PRO',
      google_product_category: p.google_product_category || DEFAULT_GOOGLE_CATEGORY,
      system_requirements: p.system_requirements || '',
      gallery_urls: p.gallery_urls || [],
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
      toast('Не удалось загрузить обложку: ' + (e as Error).message, true)
    }
    setUploading(false)
  }

  // Скриншоты для страницы товара и Google (до 10 штук)
  const uploadGallery = async (files: FileList) => {
    if (!userId) return
    setUploading(true)
    try {
      for (const file of Array.from(files).slice(0, 10)) {
        const url = await uploadImage(supabase, 'portfolio', await toJpeg(file), userId)
        setForm((f) => (f ? { ...f, gallery_urls: [...f.gallery_urls, url].slice(0, 10) } : f))
      }
    } catch (e) {
      toast('Не удалось загрузить скриншот: ' + (e as Error).message, true)
    }
    setUploading(false)
  }

  const save = async () => {
    if (!form || !userId) return
    const price = Number(form.price.replace(',', '.'))
    if (form.title.trim().length < 3) return toast('Введите название (минимум 3 символа)', true)
    if (!Number.isFinite(price) || price < 0) return toast('Введите цену числом', true)
    if (isCourse && (!form.price.trim() || price < 0.01)) return toast('Укажите стоимость курса не менее 0,01 €', true)
    const url = form.material_url.trim()
    const offline = isCourse && form.format === 'Офлайн'
    if (isCourse && offline && !form.city.trim()) return toast('Укажите город, где проходит курс', true)
    if (url && !/^https?:\/\//i.test(url)) return toast('Ссылка должна начинаться с https://', true)
    if (!url && !offline)
      return toast(
        isCourse
          ? 'Для онлайн-курса нужна ссылка доступа (Google Диск, YouTube, группа в Telegram и т.п.)'
          : 'Ссылка на Google Диск обязательна и должна начинаться с https://', true
      )
    if (!isCourse && price < 0.5) return toast('Цена должна быть не меньше 0,50 €', true)
    if (!isCourse && !form.preview_image_url) return toast('Загрузите обложку: без картинки Google не покажет товар', true)
    setSaving(true)
    const { data: savedId, error } = await supabase.rpc('pk_save_product', {
      // Тип и город передаём только для курсов, чтобы конкурсы сохранялись как раньше
      ...(isCourse ? { p_kind: 'course', p_city: form.city.trim() || null } : {}),
      p_id: form.id,
      p_title: form.title.trim(),
      p_category: form.category,
      p_format: form.format,
      p_price: price,
      p_short_description: form.short_description.trim() || null,
      p_description: form.description.trim() || null,
      p_preview_image_url: form.preview_image_url || null,
      p_material_url: url || null,
      p_is_active: form.is_active,
    })
    if (!error && !isCourse && savedId) {
      const { error: extraError } = await supabase
        .from('pk_products')
        .update({
          brand: form.brand.trim() || null,
          google_product_category: form.google_product_category || null,
          system_requirements: form.system_requirements.trim() || null,
          gallery_urls: form.gallery_urls,
        })
        .eq('id', savedId as string)
      if (extraError) {
        setSaving(false)
        return toast('Товар сохранён, но поля для Google не записались: ' + pkError(extraError) + '. Выполните supabase/digital-merchant.sql.', true)
      }
    }
    setSaving(false)
    if (error) return toast(pkError(error), true)
    setForm(null)
    await load(userId)
  }

  const toggleActive = async (p: PkProduct) => {
    if (!p.is_active && p.kind === 'course' && Number(p.price) < 0.01) return toast('Сначала укажите стоимость курса больше нуля', true)
    const { error } = await supabase.from('pk_products').update({ is_active: !p.is_active }).eq('id', p.id)
    if (error) return toast(pkError(error), true)
    if (userId) await load(userId)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка...
      </div>
    )
  }

  // Курсы выкладывают специалисты, цифровые товары AZUKITA Digital — только администратор
  const canSell = isCourse ? isSpecialist : isAdmin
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
        <h1 className="text-3xl font-light text-amber-100">{isCourse ? 'Моя Академия' : 'Мой AZUKITA Digital'}</h1>

        {error && <div className="text-red-400 text-sm">{error}</div>}

        <div className="flex flex-wrap gap-2">
          {tabBtn('purchases', `Мои покупки (${purchases.length})`)}
          {(isSpecialist || sales.length > 0) && tabBtn('sales', `Мои продажи (${sales.length})${awaiting ? ' · ждут ' + awaiting : ''}`)}
          {canSell && tabBtn('products', `${isCourse ? 'Мои курсы' : 'Мои товары'} (${products.length})`)}
        </div>

        {tab === 'purchases' && (
          <div className="space-y-3">
            {purchases.length === 0 ? (
              <p className="text-sm text-zinc-500">
                Покупок пока нет.{' '}
                <Link href={base} className="text-amber-300 underline underline-offset-4">
                  {isCourse ? 'Посмотреть курсы' : 'Перейти в каталог'}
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

        {tab === 'products' && canSell && (
          <div className="space-y-4">
            {!isCourse && (
              <p className="text-xs text-zinc-500">
                Фид для Google Merchant Center:{' '}
                <a href="/digital/merchant-feed.xml" target="_blank" className="text-amber-300 underline underline-offset-4">
                  /digital/merchant-feed.xml
                </a>
                . В него попадают активные товары с обложкой и ссылкой на файл, когда включена оплата картой.
              </p>
            )}
            {!form && (
              <button
                type="button"
                onClick={() => setForm(emptyForm(kind))}
                className="px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest"
              >
                {isCourse ? '+ Добавить курс' : '+ Добавить конкурс'}
              </button>
            )}

            {form && (
              <div className="rounded-3xl border border-amber-500/30 bg-zinc-900/60 p-6 space-y-4">
                <h2 className="text-lg text-amber-100">
                  {form.id ? (isCourse ? 'Редактировать курс' : 'Редактировать товар') : isCourse ? 'Новый курс' : 'Новый товар'}
                </h2>
                <input className={input} placeholder="Название *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <div className="grid sm:grid-cols-3 gap-3">
                  <select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    {(isCourse ? COURSE_DIRECTIONS : PK_CATEGORIES).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <select className={input} value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value })}>
                    {(isCourse ? COURSE_FORMATS : PK_FORMATS).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    className={input}
                    inputMode="decimal"
                    placeholder={isCourse ? "Цена курса, € (больше нуля) *" : `Цена для покупателя с IVA, € *`}
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
                {!isCourse && form.price.trim() && Number.isFinite(Number(form.price.replace(',', '.'))) && (
                  <p className="text-xs text-emerald-300">
                    Покупатель заплатит {formatPrice(digitalPrice(form.price.replace(',', '.')).total)}. Из них IVA {VAT_RATE}%:{' '}
                    {formatPrice(digitalPrice(form.price.replace(',', '.')).vat)}, вам останется{' '}
                    {formatPrice(digitalPrice(form.price.replace(',', '.')).net)} (до комиссии Stripe).
                  </p>
                )}
                <input
                  className={input}
                  placeholder={isCourse ? 'Коротко: чему научитесь и для кого курс (видно в каталоге)' : 'Коротко: что это и для кого (видно в каталоге)'}
                  value={form.short_description}
                  onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                />
                <textarea
                  className={`${input} min-h-[140px]`}
                  placeholder={
                    isCourse
                      ? 'Подробно: программа, сколько занятий и часов, даты, что получит ученик, нужен ли опыт'
                      : 'Подробное описание: что входит, сколько участников, сколько длится, что нужно для проведения'
                  }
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
                {isCourse && (
                  <input
                    className={input}
                    placeholder={form.format === 'Офлайн' ? 'Город, где проходит курс *' : 'Город (необязательно)'}
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                  />
                )}
                {!isCourse && (
                  <div className="rounded-2xl border border-zinc-800 p-4 space-y-3">
                    <p className="text-xs uppercase tracking-widest text-zinc-500">Для Google Merchant Center</p>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input
                        className={input}
                        placeholder="Бренд (например, AZUKITA PRO или MOI LYUDI)"
                        value={form.brand}
                        onChange={(e) => setForm({ ...form, brand: e.target.value })}
                      />
                      <select
                        className={input}
                        value={form.google_product_category}
                        onChange={(e) => setForm({ ...form, google_product_category: e.target.value })}
                      >
                        {GOOGLE_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      className={`${input} min-h-[80px]`}
                      placeholder="Системные требования: например, Windows 10/11, 4 ГБ ОЗУ, второй экран по HDMI (необязательно)"
                      value={form.system_requirements}
                      onChange={(e) => setForm({ ...form, system_requirements: e.target.value })}
                    />
                    <div className="space-y-2">
                      <label className="text-xs text-zinc-500">Скриншоты программы (до 10, без надписей и водяных знаков поверх)</label>
                      <div className="flex flex-wrap gap-2">
                        {form.gallery_urls.map((u) => (
                          <div key={u} className="relative">
                            <img src={u} alt="" className="w-24 h-16 object-cover rounded-lg border border-zinc-800" />
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, gallery_urls: form.gallery_urls.filter((x) => x !== u) })}
                              className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-zinc-800 text-[10px] text-zinc-300"
                              aria-label="Убрать скриншот"
                            >
                              <Icon name="x" className="az-ii" />
                            </button>
                          </div>
                        ))}
                      </div>
                      {form.gallery_urls.length < 10 && (
                        <input
                          type="file"
                          multiple
                          accept="image/*,.heic,.heif"
                          onChange={(e) => {
                            if (e.target.files?.length) uploadGallery(e.target.files)
                            e.target.value = ''
                          }}
                          className="text-xs text-zinc-400"
                        />
                      )}
                    </div>
                  </div>
                )}
                <div className="space-y-2">
                  <label className="text-xs uppercase tracking-widest text-amber-400">
                    {isCourse
                      ? `Ссылка доступа к курсу${form.format === 'Офлайн' ? ' (необязательно)' : ' *'}`
                      : 'Ссылка на материал (Google Диск) *'}
                  </label>
                  <input
                    className={input}
                    placeholder={isCourse ? 'https://... (Google Диск, YouTube, группа в Telegram)' : 'https://drive.google.com/...'}
                    value={form.material_url}
                    onChange={(e) => setForm({ ...form, material_url: e.target.value })}
                  />
                  <p className="text-xs text-zinc-500">
                    {isCourse ? (
                      <>
                        Ссылка на уроки, закрытую группу или файл с адресом и расписанием. Её видите только вы и
                        администратор. Ученик получит её сразу, как вы нажмёте «Оплата получена». Для офлайн-курса можно
                        оставить пустым и написать детали ученику в чате.
                      </>
                    ) : (
                      <>
                        Загрузите файлы на Google Диск и откройте доступ «всем, у кого есть ссылка». Покупатель получит эту
                        ссылку сразу после оплаты картой. Без ссылки кнопка «Купить» не сработает.
                      </>
                    )}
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
                  <Link href={productHref(p.kind, p.id)} className="text-amber-100 hover:text-amber-300">
                    {p.title}
                  </Link>
                  <div className="text-xs text-zinc-500 mt-1">
                    {p.category} · {p.format}
                    {p.city ? ` · ${p.city}` : ''} · {p.kind === 'course' && Number(p.price) < 0.01 ? 'Требуется указать цену · скрыт из каталога' : `${formatPrice(p.price, p.currency)}${p.kind === 'course' ? '' : ` с IVA (вам ${formatPrice(digitalPrice(p.price).net)})`} · ${p.is_active ? 'в каталоге' : 'скрыт'}`}
                  </div>
                  {p.kind === 'course' && Number(p.price) < 0.01 && (
                    <p className="mt-3 text-sm text-amber-300">Стоимость курса — обязательное условие публикации на AZUKITA PRO. Без неё сервис не может рассчитать комиссию 10%. Укажите фактическую стоимость обучения и повторно опубликуйте курс.</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => editProduct(p)}
                    className="px-4 py-2 rounded-full border border-zinc-700 text-[10px] uppercase tracking-widest text-zinc-300 hover:border-amber-500/50"
                  >
                    {p.kind === 'course' && Number(p.price) < 0.01 ? 'Указать цену' : 'Изменить'}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(p)}
                    disabled={!p.is_active && p.kind === 'course' && Number(p.price) < 0.01}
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
