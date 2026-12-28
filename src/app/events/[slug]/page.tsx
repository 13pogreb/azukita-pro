import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import Footer from '@/components/Footer'
import EventCard from '@/components/events/EventCard'
import ShareEvent from '@/components/events/ShareEvent'
import EventCover from '@/components/events/EventCover'
import JsonLd from '@/components/JsonLd'
import AgencyLinks from '@/components/events/AgencyLinks'
import BuyTickets from '@/components/tickets/BuyTickets'
import { getCashOptions, getMoreEvents, getPublicEvent, getTicketTypes } from '@/lib/server/events/publicEvents'
import { DEFAULT_REFUND_POLICY, salesState, type TicketType } from '@/lib/tickets'
import { SITE_URL, truncate } from '@/lib/site'
import {
  EVENTS_TELEGRAM_URL,
  EVENTS_TITLE,
  EVENT_STATUS_LABELS,
  categoryInfo,
  cityRu,
  eventPath,
  eventPlace,
  formatEventPrice,
  formatEventWhen,
  IMPORTED_PAST_TTL_DAYS,
  eventEndMs,
  isIndexableEvent,
  isPastEvent,
  localDate,
  provinceRu,
  type PublicEvent,
} from '@/lib/events'
import Icon from '@/components/ui/Icon'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const e = await getPublicEvent(slug)
  if (!e) return { title: 'Мероприятие', robots: { index: false, follow: false } }
  const when = formatEventWhen(e)
  const title = `${e.title} — ${cityRu(e.city) || 'Испания'}, ${when}`
  const description = truncate(e.summary_ru, 155) || `${categoryInfo(e.category).label}: ${e.title}. ${eventPlace(e)}, ${when}. ${formatEventPrice(e)}.`
  return {
    title,
    description,
    alternates: { canonical: eventPath(e.slug) },
    // В индекс: только будущие события региона Коста-Бланка/Валенсия с собственным описанием
    robots: isIndexableEvent(e) ? undefined : { index: false, follow: true },
    openGraph: {
      type: 'website',
      title: `${e.title} | ${EVENTS_TITLE}`,
      description,
      url: eventPath(e.slug),
    },
    twitter: { card: 'summary_large_image', title: e.title, description },
  }
}

// Разметка Schema.org Event + BreadcrumbList — только подтверждённые поля
function StructuredData({ e, types, sales }: { e: PublicEvent; types: TicketType[]; sales: string }) {
  const status: Record<string, string> = {
    scheduled: 'https://schema.org/EventScheduled',
    cancelled: 'https://schema.org/EventCancelled',
    postponed: 'https://schema.org/EventPostponed',
    rescheduled: 'https://schema.org/EventRescheduled',
  }
  const json: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: e.title,
    startDate: e.time_unknown ? localDate(e.starts_at, e.timezone) : e.starts_at,
    endDate: e.ends_at || undefined,
    eventStatus: status[e.event_status],
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    url: `${SITE_URL}${eventPath(e.slug)}`,
    description: e.summary_ru ? truncate(e.summary_ru, 300) : undefined,
    image: [e.image_url || `${SITE_URL}${eventPath(e.slug)}/opengraph-image`],
    location: {
      '@type': 'Place',
      name: e.venue_name || cityRu(e.city) || 'España',
      address: {
        '@type': 'PostalAddress',
        streetAddress: e.address || undefined,
        addressLocality: e.city || undefined,
        addressRegion: e.province || undefined,
        addressCountry: 'ES',
      },
    },
    organizer: e.organizer_name ? { '@type': 'Organization', name: e.organizer_name } : undefined,
  }
  if (e.is_free) json.isAccessibleForFree = true
  if (types.length) {
    // Билеты продаём сами: цена и наличие с нашего сайта
    const prices = types.map((t) => t.price_cents / 100)
    const availability =
      sales === 'open' ? 'https://schema.org/InStock' : sales === 'soon' ? 'https://schema.org/PreOrder' : 'https://schema.org/SoldOut'
    json.offers = {
      '@type': 'AggregateOffer',
      url: `${SITE_URL}${eventPath(e.slug)}#tickets`,
      lowPrice: Math.min(...prices),
      highPrice: Math.max(...prices),
      offerCount: types.length,
      priceCurrency: 'EUR',
      availability,
      validFrom: e.sales_open_at || undefined,
      seller: { '@type': 'Organization', name: 'AZUKITA PRO', url: SITE_URL },
    }
    if (e.organized_by_azukita) json.organizer = { '@type': 'Organization', name: 'AZUKITA PRO', url: SITE_URL }
  } else if (e.ticket_url && (e.is_free || e.price_min != null)) {
    json.offers = {
      '@type': 'Offer',
      url: e.ticket_url,
      price: e.is_free ? 0 : e.price_min,
      priceCurrency: e.currency || 'EUR',
    }
  }
  const breadcrumbJson: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: EVENTS_TITLE, item: `${SITE_URL}/events` },
      { '@type': 'ListItem', position: 3, name: e.title, item: `${SITE_URL}${eventPath(e.slug)}` },
    ],
  }
  return <JsonLd data={[json, breadcrumbJson]} />
}

const row = 'flex gap-3 text-sm text-zinc-300'

// Вызывается на сервере при каждом запросе (страница не кешируется целиком)
const isPast = (e: PublicEvent) => isPastEvent(e)

const salesNow = (e: PublicEvent) =>
  salesState({ ...e, tickets_enabled: true, tickets_status: e.tickets_status || 'on_sale', sales_open_at: e.sales_open_at || null, sales_close_at: e.sales_close_at || null }, Date.now())

// Импортированные события через 90 дней после окончания убираем (404), чтобы архив не копился
function isExpiredImport(e: PublicEvent) {
  return e.origin === 'import' && eventEndMs(e) < Date.now() - IMPORTED_PAST_TTL_DAYS * 86400_000
}

async function EventContent({ params }: Props) {
  const { slug } = await params
  const e = await getPublicEvent(slug)
  if (!e || isExpiredImport(e)) notFound()
  const cat = categoryInfo(e.category)
  const more = await getMoreEvents(e.city, e.id, localDate(new Date()))
  const shareUrl = `${SITE_URL}${eventPath(e.slug)}`
  const imported = e.origin === 'import'
  const past = isPast(e)
  const [types, cash] = e.tickets_enabled ? await Promise.all([getTicketTypes(e.id), getCashOptions(e.id)]) : [[], null]
  const sales = types.length ? salesNow(e) : 'off'
  const madrid = (iso: string | null | undefined) =>
    iso ? new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : null

  return (
    <>
      <StructuredData e={e} types={types} sales={sales} />
      <article className="grid lg:grid-cols-[1.3fr_1fr] gap-8">
        <div className="space-y-6">
          <div className="rounded-[2rem] overflow-hidden border border-zinc-800 bg-gradient-to-br from-zinc-800 via-zinc-900 to-[#1a1408] aspect-[16/9]">
            {e.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={e.image_url} alt={e.title} referrerPolicy="no-referrer" decoding="async" className="w-full h-full object-cover" />
            ) : (
              <EventCover category={e.category} city={e.city} size="large" />
            )}
          </div>
          {e.image_credit && <p className="text-[10px] text-zinc-600 -mt-4">Фото: {e.image_credit}</p>}
          {e.summary_ru && <p className="text-zinc-300 leading-relaxed whitespace-pre-line">{e.summary_ru}</p>}
        </div>

        <aside className="space-y-5">
          <div className="space-y-3">
            {e.organized_by_azukita && (
              <span className="inline-block mr-2 px-3 py-1 rounded-full bg-amber-400 text-zinc-950 text-[10px] font-bold uppercase tracking-wider">
                <Icon name="crown" className="az-ii" /> Организует AZUKITA{e.partner_name ? ` × ${e.partner_name}` : ''}
              </span>
            )}
            <Link href={`/events?category=${e.category}`} className="inline-block px-3 py-1 rounded-full border border-amber-500/30 text-[10px] uppercase tracking-wider text-amber-200">
              {cat.emoji} {cat.label}
            </Link>
            {(e.event_status !== 'scheduled' || past) && (
              <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-300">
                {past ? 'Мероприятие уже прошло' : EVENT_STATUS_LABELS[e.event_status]}
              </div>
            )}
            <h1 className="text-2xl md:text-3xl font-light text-amber-100 leading-snug">{e.title}</h1>
            {e.original_title && e.original_title !== e.title && <p className="text-xs text-zinc-500">{e.original_title}</p>}
          </div>

          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
            <div className={row}><Icon name="cal" className="az-ii" /> <span>{formatEventWhen(e)}{e.time_unknown && <span className="text-zinc-500"> (время уточняйте у организатора)</span>}</span></div>
            <div className={row}><Icon name="pin" className="az-ii" /> <span>{[cityRu(e.city), provinceRu(e.province) !== cityRu(e.city) ? provinceRu(e.province) : null].filter(Boolean).join(', ')}{e.venue_name && <><br />{e.venue_name}</>}{e.address && <><br /><span className="text-zinc-500">{e.address}</span></>}</span></div>
            <div className={row}><Icon name="ticket" className="az-ii" /> <span>{formatEventPrice(e)}</span></div>
            {e.language && <div className={row}>🗣 <span>Язык: {e.language}</span></div>}
            {e.organizer_name && <div className={row}><Icon name="user" className="az-ii" /> <span>Организатор: {e.organizer_name}</span></div>}
          </div>

          {types.length > 0 && !past && (
            <BuyTickets
              eventId={e.id}
              types={types.map((t) => ({ id: t.id, name: t.name, description: t.description, price_cents: t.price_cents, seats: t.seats }))}
              state={sales}
              salesOpenText={madrid(e.sales_open_at)}
              minGuests={e.min_guests || null}
              decisionText={madrid(e.decision_at)}
              ticketsStatus={e.tickets_status || 'on_sale'}
              vatRate={e.vat_rate || 21}
              includes={e.includes_text || null}
              refundPolicy={e.refund_policy || DEFAULT_REFUND_POLICY}
              cashDepositCents={cash ? cash.cash_deposit_cents : null}
            />
          )}

          <div className="flex flex-col gap-2">
            {e.ticket_url && !types.length && !past && !['cancelled', 'postponed'].includes(e.event_status) && (
              <a href={e.ticket_url} target="_blank" rel="noopener noreferrer nofollow" className="text-center px-6 py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
                Купить билет ↗
              </a>
            )}
            {e.source_url && (
              <a href={e.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-center px-6 py-3 border border-zinc-700 hover:border-zinc-500 rounded-full text-xs uppercase tracking-wider text-zinc-300">
                Источник информации ↗
              </a>
            )}
            {(e.address || e.venue_name) && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([e.venue_name, e.address, e.city, 'España'].filter(Boolean).join(', '))}`} target="_blank" rel="noopener noreferrer" className="text-center px-6 py-3 border border-zinc-700 hover:border-amber-500 rounded-full text-xs uppercase tracking-wider text-zinc-300">
                <Icon name="pin" className="az-ii" /> Как добраться ↗
              </a>
            )}
            <a href={EVENTS_TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="text-center px-6 py-3 border border-sky-500/40 hover:border-sky-400 rounded-full text-xs uppercase tracking-wider text-sky-300">
              <Icon name="send" className="az-ii" /> Афиша в Telegram
            </a>
          </div>

          <ShareEvent url={shareUrl} title={e.title} />

          {imported && !e.organized_by_azukita && (
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Информация взята из открытого источника{e.source_name ? ` (${e.source_name})` : ''}. AZUKITA PRO не является организатором
              и не продаёт билеты. Перед поездкой проверьте дату, время и цену на официальном сайте.
            </p>
          )}
        </aside>
      </article>

      <AgencyLinks category={e.category} city={e.city} />

      {more.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">Ещё в городе {cityRu(e.city)}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {more.map((m) => (
              <EventCard key={m.id} event={m} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}

export default function EventPage({ params }: Props) {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col">
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 py-8 md:py-12 space-y-10">
        <Link href="/events" className="text-xs text-zinc-500 hover:text-zinc-300">← {EVENTS_TITLE} — вся афиша</Link>
        <Suspense fallback={<div className="py-20 text-center text-xs uppercase tracking-widest text-zinc-500">Загрузка…</div>}>
          <EventContent params={params} />
        </Suspense>
      </div>
      <Footer />
    </main>
  )
}
