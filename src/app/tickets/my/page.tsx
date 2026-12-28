import Link from 'next/link'
import { Suspense } from 'react'
import { connection } from 'next/server'
import { adminDb, userDb } from '@/lib/server/telegram'
import { TICKET_STATUS_TEXT, priceText } from '@/lib/tickets'
import { formatEventWhen } from '@/lib/events'
import Icon from '@/components/ui/Icon'

// Вызывается на сервере при каждом запросе
const isOver = (iso: string) => new Date(iso).getTime() < Date.now() - 6 * 3600_000

async function MyTickets() {
  await connection()
  const supabase = await userDb()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-zinc-300">Войдите, чтобы видеть все свои билеты в одном месте.</p>
        <p className="text-xs text-zinc-500">Купили без входа? Ссылка на билет есть в чеке Stripe на вашей почте и в Telegram-боте.</p>
        <Link href="/auth" className="inline-block px-5 py-3 rounded-full bg-amber-500 text-zinc-950 text-xs font-bold uppercase tracking-wider">Войти</Link>
      </div>
    )
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return <p className="text-sm text-zinc-400">Раздел скоро заработает.</p>
  const db = adminDb()
  const { data: orders } = await db
    .from('ticket_orders')
    .select('token, status, quantity, amount_cents, created_at, event_id')
    .eq('user_id', user.id)
    .neq('status', 'pending')
    .neq('status', 'expired')
    .order('created_at', { ascending: false })
    .limit(50)
  const ids = [...new Set((orders || []).map((o) => o.event_id))]
  const { data: events } = ids.length
    ? await db.from('events').select('id, title, starts_at, ends_at, time_unknown, timezone').in('id', ids)
    : { data: [] }
  const byId = new Map((events || []).map((e) => [e.id, e]))
  if (!orders?.length) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-zinc-300">Пока нет билетов.</p>
        <Link href="/tickets" className="text-amber-300 text-sm underline">Мероприятия AZUKITA →</Link>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {orders.map((o) => {
        const e = byId.get(o.event_id)
        const past = e ? isOver(e.ends_at || e.starts_at) : false
        return (
          <Link key={o.token} href={`/tickets/order/${o.token}`} className={`block rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 hover:border-amber-500/50 ${past ? 'opacity-60' : ''}`}>
            <p className="text-zinc-100">{e?.title || 'Мероприятие'}</p>
            {e && <p className="text-xs text-zinc-400"><Icon name="cal" className="az-ii" /> {formatEventWhen(e)}</p>}
            <p className="text-xs text-zinc-500 mt-1">{o.quantity} бил. · {priceText(o.amount_cents)} · {o.status === 'reserved' && o.amount_cents === 0 ? 'Регистрация' : TICKET_STATUS_TEXT[o.status]}</p>
          </Link>
        )
      })}
    </div>
  )
}

export default function Page() {
  return (
    <main className="px-4 md:px-8 py-8 space-y-6 max-w-3xl">
      <h1 className="text-2xl font-light text-amber-100"><Icon name="ticket" className="az-ii" /> Мои билеты</h1>
      <Suspense fallback={<p className="text-xs text-zinc-500">Загрузка…</p>}>
        <MyTickets />
      </Suspense>
    </main>
  )
}
