'use client'

import { createBrowserClient } from '@supabase/ssr'
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  PK_STATUS_LABEL,
  PK_STATUS_STYLE,
  formatPrice,
  notifyPk,
  pkError,
  productHref,
  sectionBase,
  type PkMessage,
  type PkOrder,
} from '@/lib/prokonkurs'

function OrderPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const pathname = usePathname()
  const supabase = useMemo(
    () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!),
    []
  )
  const [userId, setUserId] = useState<string | null>(null)
  const [order, setOrder] = useState<PkOrder | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [materialUrl, setMaterialUrl] = useState<string | null>(null)
  const [messages, setMessages] = useState<PkMessage[]>([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const loadOrder = useCallback(async () => {
    const { data, error } = await supabase.from('pk_orders').select('*').eq('id', id).maybeSingle()
    if (error) {
      setError(pkError(error))
      return null
    }
    if (!data) {
      setError('Заказ не найден')
      return null
    }
    const o = data as PkOrder
    setOrder(o)
    // Ссылку база отдаст только продавцу, администратору или покупателю после оплаты
    const { data: mat } = await supabase
      .from('pk_product_materials')
      .select('material_url')
      .eq('product_id', o.product_id)
      .maybeSingle()
    setMaterialUrl(mat?.material_url ?? null)
    return o
  }, [supabase, id])

  const mergeMessages = useCallback((incoming: PkMessage[]) => {
    setMessages((prev) => {
      const byId = new Map(prev.map((m) => [m.id, m]))
      incoming.forEach((m) => byId.set(m.id, m))
      return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
    })
  }, [])

  const loadMessages = useCallback(async () => {
    const { data } = await supabase.from('pk_messages').select('*').eq('order_id', id).order('created_at')
    if (data) mergeMessages(data as PkMessage[])
  }, [supabase, id, mergeMessages])

  useEffect(() => {
    const init = async () => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) {
        window.location.href = '/auth'
        return
      }
      setUserId(auth.user.id)
      const o = await loadOrder()
      if (o) {
        await loadMessages()
        const { data: profs } = await supabase.from('profiles').select('id, full_name').in('id', [o.buyer_id, o.seller_id])
        const map: Record<string, string> = {}
        ;(profs || []).forEach((p: { id: string; full_name: string | null }) => (map[p.id] = p.full_name || ''))
        setNames(map)
      }
      setLoading(false)
    }
    init()
  }, [supabase, loadOrder, loadMessages])

  // Живые обновления чата + запасной опрос (заодно подхватываем смену статуса)
  useEffect(() => {
    const channel = supabase
      .channel(`pk_chat_${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'pk_messages', filter: `order_id=eq.${id}` },
        (payload) => {
          const m = payload.new as PkMessage
          mergeMessages([m])
          if (m.is_system) loadOrder()
        }
      )
      .subscribe()
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadMessages()
        loadOrder()
      }
    }, 6000)
    return () => {
      clearInterval(poll)
      supabase.removeChannel(channel)
    }
  }, [supabase, id, mergeMessages, loadMessages, loadOrder])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const send = async () => {
    const body = text.trim()
    if (!body || !userId) return
    setText('')
    const { data, error } = await supabase
      .from('pk_messages')
      .insert({ order_id: id, sender_id: userId, body })
      .select()
      .single()
    if (error) {
      alert('Ошибка отправки: ' + pkError(error))
      setText(body)
      return
    }
    mergeMessages([data as PkMessage])
    notifyPk(id, 'message')
  }

  const setStatus = async (action: 'payment_sent' | 'paid' | 'cancel', confirmText: string) => {
    if (!confirm(confirmText)) return
    setBusy(true)
    const { error } = await supabase.rpc('pk_set_order_status', { p_order_id: id, p_action: action })
    setBusy(false)
    if (error) {
      alert(pkError(error))
      return
    }
    notifyPk(id, action === 'cancel' ? 'cancelled' : action)
    await Promise.all([loadOrder(), loadMessages()])
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
        Загрузка заказа...
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-4 p-6">
        <div className="text-red-400 text-sm">{error}</div>
        <Link href={`${pathname?.startsWith('/courses') ? '/courses' : '/prokonkurs'}/my`} className="px-6 py-2.5 bg-amber-500 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-full">
          Мои заказы
        </Link>
      </div>
    )
  }

  const isBuyer = userId === order.buyer_id
  const isCourse = order.product_kind === 'course'
  const base = sectionBase(order.product_kind)
  const isSeller = userId === order.seller_id
  const open = order.status === 'pending_payment' || order.status === 'payment_sent'
  const canChat = isBuyer || isSeller
  const nameOf = (uid: string | null) =>
    uid === order.seller_id ? names[uid] || 'Продавец' : uid === order.buyer_id ? names[uid] || 'Покупатель' : 'AZUKITA'

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-6 md:p-12">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link href={`${base}/my`} className="inline-block py-3 -my-3 text-xs uppercase tracking-widest text-zinc-400 hover:text-amber-400 transition">
            ← Мои заказы
          </Link>
          <Link href={base} className="inline-block py-3 -my-3 text-xs uppercase tracking-widest text-zinc-400 hover:text-amber-400 transition">
            {isCourse ? 'Обучение →' : 'ProKonkurs →'}
          </Link>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl p-6 md:p-8 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-zinc-500">
                Заказ от {new Date(order.created_at).toLocaleDateString('ru-RU')}
              </p>
              <Link href={productHref(order.product_kind, order.product_id)} className="text-2xl font-light text-amber-100 hover:text-amber-300">
                {order.product_title}
              </Link>
              <p className="text-sm text-zinc-400 mt-1">
                {isBuyer ? `Продавец: ${nameOf(order.seller_id)}` : `Покупатель: ${nameOf(order.buyer_id)}`}
              </p>
            </div>
            <div className="text-right space-y-2">
              <div className="text-2xl font-light text-amber-300">{formatPrice(order.price, order.currency)}</div>
              <span className={`inline-block text-[10px] uppercase tracking-widest px-3 py-1 rounded-full border ${PK_STATUS_STYLE[order.status]}`}>
                {PK_STATUS_LABEL[order.status]}
              </span>
            </div>
          </div>

          {/* Доступ к материалу */}
          {order.status === 'paid' && materialUrl ? (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 space-y-3">
              <p className="text-sm text-emerald-200">
                {isBuyer
                  ? isCourse
                    ? '🎉 Оплата подтверждена! Доступ к курсу:'
                    : '🎉 Оплата подтверждена! Ваш материал:'
                  : 'Ссылка открыта покупателю:'}
              </p>
              <a
                href={materialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs uppercase tracking-widest"
              >
                {isCourse ? 'Открыть курс' : 'Открыть материал'}
              </a>
              <p className="text-xs text-zinc-400 break-all">{materialUrl}</p>
            </div>
          ) : order.status === 'paid' && isCourse ? (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-sm text-emerald-200">
              {isBuyer
                ? '🎉 Оплата подтверждена, вы записаны на курс! Адрес, время и детали автор пришлёт в чате ниже.'
                : 'Оплата подтверждена. Напишите ученику в чате адрес, время и все детали курса.'}
            </div>
          ) : isBuyer && open ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 text-sm text-zinc-300 space-y-1">
              <p>
                {isCourse
                  ? '🔒 Доступ к курсу и все детали откроются здесь сразу после того, как автор подтвердит оплату.'
                  : '🔒 Ссылка на материал откроется здесь сразу после того, как продавец подтвердит оплату.'}
              </p>
              <p className="text-zinc-500 text-xs">
                Договоритесь об оплате в чате ниже, переведите деньги продавцу и нажмите «Я оплатил».
              </p>
            </div>
          ) : (isSeller || !isBuyer) && materialUrl && open ? (
            <p className="text-xs text-zinc-500 break-all">Ссылка (покупатель её пока не видит): {materialUrl}</p>
          ) : null}

          {/* Действия */}
          {open && (
            <div className="flex flex-wrap gap-3">
              {isBuyer && order.status === 'pending_payment' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStatus('payment_sent', 'Подтвердите, что вы перевели оплату продавцу.')}
                  className="px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold text-xs uppercase tracking-widest"
                >
                  Я оплатил
                </button>
              )}
              {isBuyer && order.status === 'payment_sent' && (
                <p className="text-sm text-sky-300">Вы отметили оплату. Ждём подтверждения от продавца.</p>
              )}
              {(isSeller || (!isBuyer && !isSeller)) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setStatus(
                      'paid',
                      isCourse
                        ? 'Подтвердите, что деньги поступили. Покупателю сразу откроется доступ к курсу.'
                        : 'Подтвердите, что деньги поступили. Покупателю сразу откроется ссылка на материал.'
                    )
                  }
                  className="px-6 py-3 rounded-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold text-xs uppercase tracking-widest"
                >
                  Оплата получена
                </button>
              )}
              {(isSeller || order.status === 'pending_payment') && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStatus('cancel', 'Отменить заказ?')}
                  className="px-6 py-3 rounded-full border border-zinc-700 hover:border-red-500/50 text-zinc-400 hover:text-red-300 text-xs uppercase tracking-widest"
                >
                  Отменить заказ
                </button>
              )}
            </div>
          )}
          {isSeller && order.status === 'paid' && (
            <p className="text-xs text-zinc-500">
              Не забудьте перевести комиссию площадке AZUKITA PRO: {formatPrice((order.price * order.commission_percent) / 100, order.currency)} (
              {order.commission_percent}%).
            </p>
          )}
        </div>

        {/* Чат */}
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl flex flex-col h-[520px]">
          <div className="px-6 py-4 border-b border-zinc-800 text-xs uppercase tracking-widest text-zinc-400">Чат по заказу</div>
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {messages.map((m) =>
              m.is_system ? (
                <div key={m.id} className="text-center">
                  <div className="inline-block max-w-[90%] text-xs text-zinc-300 bg-zinc-800/70 border border-zinc-700 rounded-2xl px-4 py-2 whitespace-pre-line">
                    {m.body}
                  </div>
                </div>
              ) : (
                <div key={m.id} className={`flex ${m.sender_id === userId ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm whitespace-pre-line break-words ${
                      m.sender_id === userId ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-100'
                    }`}
                  >
                    {m.sender_id !== userId && <div className="text-[10px] opacity-60 mb-0.5">{nameOf(m.sender_id)}</div>}
                    {m.body}
                    <div className="text-[10px] opacity-60 mt-1 text-right">
                      {new Date(m.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              )
            )}
            <div ref={bottomRef} />
          </div>
          {canChat && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send()
              }}
              className="p-3 md:p-4 border-t border-zinc-800 flex gap-2"
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={isSeller ? 'Например: номер карты для оплаты...' : 'Напишите продавцу...'}
                className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-full px-5 py-3 text-sm focus:outline-none focus:border-amber-500/50"
              />
              <button
                type="submit"
                disabled={!text.trim()}
                aria-label="Отправить"
                className="shrink-0 px-4 md:px-6 py-3 rounded-full bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-xs uppercase tracking-widest"
              >
                <span className="md:hidden text-base leading-none">➤</span>
                <span className="hidden md:inline">Отправить</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  )
}

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
          Загрузка...
        </div>
      }
    >
      <OrderPageContent params={params} />
    </Suspense>
  )
}
