import { Suspense } from 'react'
import Link from 'next/link'
import { deliveryForSession } from '@/lib/server/digital'
import { BUSINESS } from '@/lib/business'
import Icon from '@/components/ui/Icon'

type Props = { searchParams: Promise<{ session_id?: string }> }

const shell = 'min-h-screen bg-[#0a0a0a] text-zinc-100 p-6 md:p-16 flex items-center justify-center'
const card = 'max-w-xl w-full bg-zinc-900/60 border border-zinc-800/80 rounded-3xl p-8 md:p-12 space-y-6 text-center'

async function Delivery({ searchParams }: Props) {
  const sessionId = (await searchParams).session_id || ''
  let delivery = null
  try {
    delivery = await deliveryForSession(sessionId)
  } catch {
    delivery = null
  }

  if (!delivery) {
    return (
      <main className={shell}>
        <div className={card}>
          <h1 className="text-2xl font-light text-amber-100">Проверяем оплату…</h1>
          <p className="text-sm text-zinc-400">
            Банк ещё не подтвердил платёж. Обновите страницу через минуту. Если деньги списались, а ссылки нет, напишите
            нам{BUSINESS.email ? <> на <a className="text-amber-300 underline" href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a></> : null}, и мы пришлём
            её в течение {BUSINESS.replyHours} часов.
          </p>
          <Link href="/digital" className="inline-block text-amber-300 underline underline-offset-4 text-sm">В каталог AZUKITA Digital</Link>
        </div>
      </main>
    )
  }

  return (
    <main className={shell}>
      <div className={card}>
        <div className="text-4xl"><Icon name="check" className="az-ii" /></div>
        <h1 className="text-2xl font-light text-amber-100">Спасибо за покупку!</h1>
        <p className="text-zinc-300">«{delivery.title}»</p>
        {delivery.materialUrl ? (
          <a
            href={delivery.materialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block px-10 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest"
          >
            Скачать
          </a>
        ) : (
          <p className="text-sm text-amber-300">Ссылку пришлём на ваш email в течение {BUSINESS.replyHours} часов.</p>
        )}
        <p className="text-xs text-zinc-500 leading-relaxed">
          Сохраните эту страницу в закладки: ссылка на скачивание всегда открывается по ней.
          {" "}Если вы вошли в аккаунт, покупка также есть в
          разделе <Link href="/digital/my" className="underline">«Мои покупки»</Link>.
        </p>
      </div>
    </main>
  )
}

export default function DigitalSuccessPage(props: Props) {
  return (
    <Suspense fallback={<div className={shell}><div className="text-zinc-500 text-xs uppercase tracking-widest">Проверяем оплату…</div></div>}>
      <Delivery {...props} />
    </Suspense>
  )
}
