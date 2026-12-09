'use client'

import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { DIGITAL_CONSENT_TEXT, DIGITAL_DELIVERY_FULL, DIGITAL_PRICE_NOTE, VAT_RATE, digitalPrice } from '@/lib/digitalShop'
import { formatPrice, notifyPk, orderHref, pkError, sectionBase, type PkKind, type PkProduct } from '@/lib/prokonkurs'

export default function PkProductClient({
  kind,
  id,
  initialProduct,
  initialSellerName = '',
  checkoutReady = false,
}: {
  kind: PkKind
  id: string
  initialProduct: PkProduct | null
  initialSellerName?: string
  checkoutReady?: boolean
}) {
  const router = useRouter()
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [product, setProduct] = useState<PkProduct | null>(initialProduct)
  const [sellerName, setSellerName] = useState(initialSellerName)
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(!initialProduct)
  const [buying, setBuying] = useState(false)
  const [error, setError] = useState('')
  const [consent, setConsent] = useState(false)
  const [cancelled, setCancelled] = useState(false)


  // Цифровые товары оплачиваются картой через Stripe Checkout, без регистрации
  const buyDigital = async () => {
    if (!consent) return alert('Отметьте согласие на мгновенный доступ к цифровому товару')
    setBuying(true)
    try {
      const res = await fetch('/api/stripe/digital-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: id, consent: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.url) {
        window.location.href = data.url
        return
      }
      alert(data.error || 'Не удалось открыть оплату. Попробуйте ещё раз.')
    } catch {
      alert('Нет связи. Попробуйте ещё раз.')
    }
    setBuying(false)
  }

  useEffect(() => {
    const load = async () => {
      const { data: auth } = await supabase.auth.getUser()
      setUserId(auth.user?.id ?? null)
      setCancelled(new URLSearchParams(window.location.search).get('cancelled') === '1')
      if (initialProduct) return

      const { data, error } = await supabase.from('pk_products').select('*').eq('id', id).maybeSingle()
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
  }, [supabase, id, initialProduct])

  const buy = async () => {
    if (product?.kind === 'course' && Number(product.price) < 0.01) return alert('Автор ещё не указал стоимость курса')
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

  const urlBase = kind === 'course' ? '/courses' : '/digital'

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка...
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-4 p-6">
        <div className="text-red-400 text-sm">{error || 'Товар не найден или снят с продажи'}</div>
        <Link href={urlBase} className="px-6 py-2.5 bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-full">
          В каталог
        </Link>
      </div>
    )
  }

  const isOwn = userId === product.seller_id
  const isCourse = (product.kind || kind) === 'course'
  const base = sectionBase(product.kind || kind)

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-6 md:p-16">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl overflow-hidden shadow-2xl">
          {product.preview_image_url && (
            // eslint-disable-next-line @next/next/no-img-element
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
            {isCourse ? (
            <p className="text-sm text-zinc-500">
              Автор:{' '}
              <Link href={`/specialist/${product.seller_id}`} className="text-zinc-300 hover:text-amber-300 underline underline-offset-4">
                {sellerName || 'Специалист'}
              </Link>
            </p>
            ) : (
              <p className="text-sm text-zinc-500">Бренд: <span className="text-zinc-300">{product.brand || 'AZUKITA PRO'}</span> · цифровой товар</p>
            )}
            {product.short_description && <p className="text-zinc-300">{product.short_description}</p>}
            {product.description && (
              <div className="text-sm text-zinc-400 whitespace-pre-line leading-relaxed border-t border-zinc-800 pt-6">
                {product.description}
              </div>
            )}

            {!isCourse && product.gallery_urls && product.gallery_urls.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-zinc-800 pt-6">
                {product.gallery_urls.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt={`${product.title} — скриншот`} className="w-full h-32 object-cover rounded-xl border border-zinc-800" loading="lazy" />
                  </a>
                ))}
              </div>
            )}
            {!isCourse && product.system_requirements && (
              <div className="border-t border-zinc-800 pt-6 space-y-2">
                <h2 className="text-xs uppercase tracking-widest text-amber-400">Системные требования</h2>
                <p className="text-sm text-zinc-400 whitespace-pre-line">{product.system_requirements}</p>
              </div>
            )}
            {!isCourse ? (
              <div id="buy" className="border-t border-zinc-800 pt-6 space-y-5">
                {cancelled && (
                  <div className="rounded-2xl border border-zinc-700 bg-zinc-950 p-4 text-sm text-zinc-400">Оплата отменена, деньги не списаны.</div>
                )}
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div>
                    <div className="text-3xl font-light text-amber-300">{formatPrice(digitalPrice(product.price).total)}</div>
                    <div className="text-xs text-zinc-500 mt-1">{DIGITAL_PRICE_NOTE}</div>
                    <div className="text-[11px] text-zinc-600">
                      Без IVA {formatPrice(digitalPrice(product.price).net)} + IVA {VAT_RATE}% {formatPrice(digitalPrice(product.price).vat)}
                    </div>
                  </div>
                  <div className="text-xs text-emerald-300">Доставка: 0 € · мгновенно</div>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-2 text-xs text-zinc-400 leading-relaxed">
                  <p><b className="text-zinc-200">Как вы получите товар.</b> {DIGITAL_DELIVERY_FULL}</p>
                  <p>
                    <Link href="/info/delivery" className="underline underline-offset-4 hover:text-amber-300">Доставка и оплата</Link> ·{' '}
                    <Link href="/info/refund" className="underline underline-offset-4 hover:text-amber-300">Возврат</Link> ·{' '}
                    <Link href="/info/terms" className="underline underline-offset-4 hover:text-amber-300">Условия продажи</Link> ·{' '}
                    <Link href="/info/contacts" className="underline underline-offset-4 hover:text-amber-300">Продавец и контакты</Link>
                  </p>
                </div>
                {checkoutReady && product.is_active ? (
                  <>
                    <label className="flex items-start gap-3 text-xs text-zinc-300 leading-relaxed cursor-pointer">
                      <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                      <span>{DIGITAL_CONSENT_TEXT}</span>
                    </label>
                    <button
                      type="button"
                      onClick={buyDigital}
                      disabled={buying || !consent}
                      className="w-full sm:w-auto px-10 py-3 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold text-xs uppercase tracking-widest"
                    >
                      {buying ? 'Открываем оплату...' : `Купить за ${formatPrice(digitalPrice(product.price).total)}`}
                    </button>
                    <p className="text-[11px] text-zinc-500">Безопасная оплата картой, Apple Pay или Google Pay через Stripe. Регистрация не нужна.</p>
                  </>
                ) : (
                  <p className="text-sm text-zinc-400">{product.is_active ? 'Оплата картой скоро заработает.' : 'Товар снят с продажи.'}</p>
                )}
              </div>
            ) : (
            <>
            <div id="buy" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-zinc-800 pt-6">
              <span className="text-3xl font-light text-amber-300">
                {isCourse && Number(product.price) < 0.01 ? 'Цена не указана' : formatPrice(product.price, product.currency)}
              </span>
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
                  disabled={buying || !product.is_active || (isCourse && Number(product.price) < 0.01)}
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
            </>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
