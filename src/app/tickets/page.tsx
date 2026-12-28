import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { connection } from 'next/server'
import Footer from '@/components/Footer'
import EventCard from '@/components/events/EventCard'
import { getAzukitaEvents } from '@/lib/server/events/publicEvents'
import { localDate } from '@/lib/events'
import Icon from '@/components/ui/Icon'

const TITLE = 'AZUKITA Tickets — билеты на наши вечеринки, игры и концерты'
const DESCRIPTION =
  'Мероприятия, которые организует AZUKITA на Коста-Бланке: вечеринки, мафия, музыкальное лото, концерты. Билет с QR-кодом сразу после оплаты, фактура, возврат при отмене.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/tickets' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/tickets' },
}

async function List() {
  await connection()
  const events = await getAzukitaEvents(localDate(new Date()))
  if (!events.length) {
    return (
      <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-8 text-center space-y-3">
        <p className="text-zinc-300">Скоро объявим новые мероприятия.</p>
        <Link href="/events" className="text-xs text-amber-300 underline underline-offset-4">Пока посмотрите всю афишу →</Link>
      </div>
    )
  }
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {events.map((e) => (
        <EventCard key={e.id} event={e} />
      ))}
    </div>
  )
}

export default function TicketsPage() {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col">
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 py-8 md:py-12 space-y-8">
        <section className="rounded-[2rem] border border-amber-400/40 bg-gradient-to-br from-amber-400/10 via-zinc-950 to-zinc-950 px-6 py-10 md:px-12 space-y-4">
          <span className="inline-block px-3 py-1 rounded-full bg-amber-400 text-zinc-950 text-[10px] font-bold uppercase tracking-wider"><Icon name="crown" className="az-ii" /> Организует AZUKITA</span>
          <h1 className="text-3xl md:text-4xl font-light text-amber-100">AZUKITA Tickets</h1>
          <p className="text-sm text-zinc-300 max-w-2xl">
            Наши вечеринки, игры и концерты. Оплата картой, Apple Pay или Google Pay. Билет с QR-кодом открывается сразу, его можно получить в Telegram.
          </p>
          <div className="flex gap-3 flex-wrap text-xs">
            <Link href="/tickets/my" className="px-4 py-2 rounded-full border border-zinc-700 text-zinc-300 hover:border-amber-500"><Icon name="ticket" className="az-ii" /> Мои билеты</Link>
            <Link href="/events" className="px-4 py-2 rounded-full border border-zinc-700 text-zinc-300 hover:border-amber-500">Вся афиша</Link>
          </div>
        </section>
        <Suspense fallback={<p className="text-xs text-zinc-500">Загрузка…</p>}>
          <List />
        </Suspense>
      </div>
      <Footer />
    </main>
  )
}
