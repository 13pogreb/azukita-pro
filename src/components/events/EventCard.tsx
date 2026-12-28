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
import Icon from '@/components/ui/Icon'

// Карточка мероприятия в афише. Картинка грузится лениво и не скачивается сайтом заранее.
export default function EventCard({ event }: { event: PublicEvent }) {
  const cat = categoryInfo(event.category)
  const off = event.event_status !== 'scheduled'
  const ours = Boolean(event.organized_by_azukita)
  const branded = event.origin === 'import' && !event.image_url && !ours && !off
  const selling = Boolean(event.tickets_enabled) && !off && event.tickets_status !== 'failed' && event.tickets_status !== 'cancelled'
  return (
    <Link
      href={eventPath(event.slug) + (selling ? '#tickets' : '')}
      className={`group flex flex-col rounded-3xl border overflow-hidden transition ${
        ours ? 'border-amber-400/50 bg-gradient-to-b from-amber-400/10 to-zinc-900/40 hover:border-amber-300' : 'border-zinc-800/80 bg-zinc-900/40 hover:border-amber-500/40'
      }`}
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
          <EventCover category={event.category} city={event.city} cardTitle={branded ? event.title : undefined} />
        )}
        {event.image_url && <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-zinc-950/80 backdrop-blur text-[10px] uppercase tracking-wider text-amber-200">
          {cat.emoji} {cat.label}
        </span>}
        {ours && (
          <span className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-amber-400 text-zinc-950 text-[10px] font-bold uppercase tracking-wider">
            <Icon name="crown" className="az-ii" /> Организует AZUKITA
          </span>
        )}
        {event.is_free && (
          <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-emerald-500/90 text-[10px] uppercase tracking-wider text-zinc-950 font-bold">
            Бесплатно
          </span>
        )}
      </div>
      <div className="flex-1 flex flex-col p-5 space-y-2">
        {event.restaurant_id && <span className="self-start text-xs font-medium text-amber-300">🍽 От ресторана</span>}
        {off && (
          <span className="self-start px-2.5 py-0.5 rounded-full border border-red-500/40 bg-red-500/10 text-[10px] uppercase tracking-wider text-red-300">
            {EVENT_STATUS_LABELS[event.event_status]}
          </span>
        )}
        <h3 className={!branded ? `text-base font-medium text-zinc-100 leading-snug line-clamp-2 ${event.event_status === 'cancelled' ? 'line-through opacity-60' : ''}` : 'sr-only'}>
          {event.title}
        </h3>
        <div className="text-xs text-amber-200/90"><Icon name="cal" className="az-ii" /> {formatEventWhen(event)}</div>
        {eventPlace(event) && <div className="text-xs text-zinc-400 line-clamp-1"><Icon name="pin" className="az-ii" /> {eventPlace(event)}</div>}
        <div className="mt-auto pt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-300"><Icon name="ticket" className="az-ii" /> {formatEventPrice(event)}</span>
          {selling && (
            <span className="px-3 py-1.5 rounded-full bg-amber-500 text-zinc-950 text-[10px] font-bold uppercase tracking-wider">{event.is_free ? 'Записаться' : 'Купить билет'}</span>
          )}
        </div>
      </div>
    </Link>
  )
}

