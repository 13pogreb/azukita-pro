import Link from 'next/link'
import EventCover from './EventCover'
import {
  EVENT_STATUS_LABELS,
  categoryInfo,
  eventPath,
  eventPlace,
  formatEventPrice,
  formatEventWhen,
  type PublicEvent,
} from '@/lib/events'

// Карточка мероприятия в афише. Картинка грузится лениво и не скачивается сайтом заранее.
export default function EventCard({ event }: { event: PublicEvent }) {
  const cat = categoryInfo(event.category)
  const off = event.event_status !== 'scheduled'
  return (
    <Link
      href={eventPath(event.slug)}
      className="group flex flex-col rounded-3xl border border-zinc-800/80 bg-zinc-900/40 hover:border-amber-500/40 overflow-hidden transition"
    >
      <div className="relative aspect-[16/9] bg-gradient-to-br from-zinc-800 via-zinc-900 to-[#1a1408] overflow-hidden">
        {event.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.image_url}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-500"
          />
        ) : (
          <EventCover category={event.category} city={event.city} />
        )}
        {event.image_url && <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-zinc-950/80 backdrop-blur text-[10px] uppercase tracking-wider text-amber-200">
          {cat.emoji} {cat.label}
        </span>}
        {event.is_free && (
          <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-emerald-500/90 text-[10px] uppercase tracking-wider text-zinc-950 font-bold">
            Бесплатно
          </span>
        )}
      </div>
      <div className="flex-1 flex flex-col p-5 space-y-2">
        {off && (
          <span className="self-start px-2.5 py-0.5 rounded-full border border-red-500/40 bg-red-500/10 text-[10px] uppercase tracking-wider text-red-300">
            {EVENT_STATUS_LABELS[event.event_status]}
          </span>
        )}
        <h3 className={`text-base font-medium text-zinc-100 leading-snug line-clamp-2 ${event.event_status === 'cancelled' ? 'line-through opacity-60' : ''}`}>
          {event.title}
        </h3>
        <div className="text-xs text-amber-200/90">📅 {formatEventWhen(event)}</div>
        {eventPlace(event) && <div className="text-xs text-zinc-400 line-clamp-1">📍 {eventPlace(event)}</div>}
        <div className="mt-auto pt-2 text-xs text-zinc-300">🎟 {formatEventPrice(event)}</div>
      </div>
    </Link>
  )
}
