'use client'

import { createBrowserClient } from '@supabase/ssr'
import { Suspense, use, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { formatPrice, notifyPk, orderHref, pkError, sectionBase, type PkProduct } from '@/lib/prokonkurs'

// Одна страница и для конкурса ProKonkurs (/prokonkurs/[id]), и для курса (/courses/[id])

function ProductPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const pathname = usePathname()
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [product, setProduct] = useState<PkProduct | null>(null)
  const [sellerName, setSellerName] = useState('')
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [buying, setBuying] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const [{ data: auth }, { data, error }] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('pk_products').select('*').eq('id', id).maybeSingle(),
      ])
      setUserId(auth.user?.id ?? null)
      if (error) setError(pkError(error))
      else if (!data) setError('Товар не найден или снят с продажи')
      else {
        setProduct(data as PkProduct)
        const { data: prof } = await supabase.from('profiles').select('full_name').eq('id', data.seller_id).maybeSingle()
        setSellerName(prof?.full_name || '')
      }
      setLoading(false)
    }
    load()
  }, [supabase, id])

  const buy = async () => {
    if (!userId) {
      router.push('/auth')
      return
    }
    setBuying(true)
    const { data, error } = await supabase.rpc('pk_create_order', { p_product_id: id })
    if (error || !data) {
      alert(pkError(error))
      setBuying(false)
      return
    }
    notifyPk(data as string, 'new_order')
    router.push(orderHref(product?.kind, data as string))
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка...
      </div>
    )
  }

  const urlBase = pathname?.startsWith('/courses') ? '/courses' : '/prokonkurs'

  if (error || !product) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-4 p-6">
        <div className="text-red-400 text-sm">{error}</div>
        <Link href={urlBase} className="px-6 py-2.5 bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-full">
          В каталог
        </Link>
      </div>
    )
  }

  const isOwn = userId === product.seller_id
  const isCourse = product.kind === 'course'
  const base = sectionBase(product.kind)

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-6 md:p-16">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link href={base} className="inline-block py-3 -my-3 text-xs uppercase tracking-widest text-zinc-400 hover:text-amber-400 transition">
            {isCourse ? '← Все курсы' : '← Все конкурсы'}
          </Link>
          <Link href={`${base}/my`} className="inline-block py-3 -my-3 text-xs uppercase tracking-widest text-zinc-400 hover:text-amber-400 transition">
            Мои покупки →
          </Link>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl overflow-hidden shadow-2xl">
          {product.preview_image_url && (
            <img src={product.preview_image_url} alt={product.title} className="w-full max-h-[420px] object-cover" />
          )}
          <div className="p-8 md:p-12 space-y-6">
            <div className="flex flex-wrap gap-2">
              <span className="text-[10px] uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
                {product.category}
              </span>
              <span className="text-[10px] uppercase tracking-widest text-zinc-400 bg-zinc-950 px-3 py-1 rounded-full border border-zinc-800">
                {isCourse ? (product.format === 'Онлайн' ? '💻 Онлайн' : '📍 Офлайн') : product.format}
              </span>
              {product.city && (
                <span className="text-[10px] uppercase tracking-widest text-zinc-400 bg-zinc-950 px-3 py-1 rounded-full border border-zinc-800">
                  {product.city}
                </span>
              )}
              {!product.is_active && (
                <span className="text-[10px] uppercase tracking-widest text-red-300 bg-red-500/10 px-3 py-1 rounded-full border border-red-500/30">
                  Снят с продажи
                </span>
              )}
            </div>
            <h1 className="text-3xl font-light text-amber-100">{product.title}</h1>
            <p className="text-sm text-zinc-500">
              Автор:{' '}
              <Link href={`/specialist/${product.seller_id}`} className="text-zinc-300 hover:text-amber-300 underline underline-offset-4">
                {sellerName || 'Специалист'}
              </Link>
            </p>
            {product.short_description && <p className="text-zinc-300">{product.short_description}</p>}
            {product.description && (
              <div className="text-sm text-zinc-400 whitespace-pre-line leading-relaxed border-t border-zinc-800 pt-6">
                {product.description}
              </div>
            )}

            <div id="buy" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-zinc-800 pt-6">
              <span className="text-3xl font-light text-amber-300">{formatPrice(product.price, product.currency)}</span>
              {isOwn ? (
                <Link
                  href={`${base}/my`}
                  className="px-8 py-3 rounded-full border border-zinc-700 text-xs uppercase tracking-widest text-zinc-300 hover:border-amber-500/50 text-center"
                >
                  {isCourse ? 'Это ваш курс — редактировать' : 'Это ваш товар — редактировать'}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={buy}
                  disabled={buying || !product.is_active}
                  className="px-10 py-3 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold text-xs uppercase tracking-widest"
                >
                  {buying
                    ? 'Оформляем...'
                    : isCourse
                      ? userId
                        ? 'Записаться'
                        : 'Войти и записаться'
                      : userId
                        ? 'Купить'
                        : 'Войти и купить'}
                </button>
              )}
            </div>
            <p className="text-xs text-zinc-500 leading-relaxed">
              {isCourse
                ? 'Оплата идёт напрямую автору курса. После нажатия «Записаться» откроется чат: автор напишет, как оплатить. Когда он подтвердит оплату, доступ к курсу и все детали появятся на странице заказа.'
                : 'Оплата идёт напрямую автору. После нажатия «Купить» откроется чат: автор напишет, как оплатить. Когда он подтвердит оплату, ссылка на материал сразу появится на странице заказа.'}
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}

export default function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка...
        </div>
      }
    >
      <ProductPageContent params={params} />
    </Suspense>
  )
}
