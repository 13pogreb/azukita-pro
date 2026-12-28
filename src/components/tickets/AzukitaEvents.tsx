import Link from 'next/link'
import EventCard from '@/components/events/EventCard'
import type { PublicEvent } from '@/lib/events'
import Icon from '@/components/ui/Icon'

// Золотой блок «Организует AZUKITA» вверху афиши (как ТОП-специалисты)
export default function AzukitaEvents({ events }: { events: PublicEvent[] }) {
  if (!events.length) return null
  return (
    <section className="rounded-[2rem] border border-amber-400/40 bg-gradient-to-br from-amber-400/10 via-zinc-950 to-zinc-950 p-5 md:p-7 space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-full bg-amber-400 text-zinc-950 text-[10px] font-bold uppercase tracking-wider"><Icon name="crown" className="az-ii" /> Организует AZUKITA</span>
          <span className="text-xs text-zinc-400">Билеты здесь, QR сразу после оплаты</span>
        </div>
        <Link href="/tickets" className="text-xs text-amber-300 hover:text-amber-200">Все наши события →</Link>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {events.map((e) => (
          <EventCard key={e.id} event={e} />
        ))}
      </div>
    </section>
  )
}
