import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import Footer from '@/components/Footer'
import EventCard from '@/components/events/EventCard'
import EventFiltersBar from '@/components/events/EventFiltersBar'
import AgencyLinks from '@/components/events/AgencyLinks'
import JsonLd from '@/components/JsonLd'
import { getAzukitaEvents, getPublicEvents } from '@/lib/server/events/publicEvents'
import AzukitaEvents from '@/components/tickets/AzukitaEvents'
import { COLLECTIONS, COLLECTION_KINDS } from '@/lib/eventCollections'
import { SITE_URL, truncate } from '@/lib/site'
import {
  EVENTS_TELEGRAM_URL,
  EVENTS_TITLE,
  categoryInfo,
  cityRu,
  filtersToQuery,
  isSeoRegion,
  localDate,
  parseEventFilters,
  provinceRu,
  type EventFilters,
} from '@/lib/events'
import Icon from '@/components/ui/Icon'

// «Давай сходим?» — публичная афиша. Открыта без регистрации.
// Страница только читает одобренные события из базы (по 12, с фильтрами на сервере);
// поиск новых мероприятий здесь никогда не запускается — он работает в фоне раз в сутки.

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const TITLE = `${EVENTS_TITLE} — Афиша Коста-Бланки`
const DESCRIPTION =
  'Концерты, фестивали, вечеринки, театр, stand-up, выставки, ярмарки и детские мероприятия на Коста-Бланке и в Валенсии: Торревьеха, Аликанте, Бенидорм, Эльче, Ориуэла, Алтея, Валенсия.'

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = parseEventFilters(await searchParams)
  const parts = [f.category ? categoryInfo(f.category).label : null, f.city ? cityRu(f.city) : f.province ? provinceRu(f.province) : null].filter(Boolean)
  const title = parts.length ? `${parts.join(' — ')}: афиша` : TITLE
  // Индексируем только «чистые» страницы: город и/или категория, без поиска и дат
  // и только города/провинции региона, где работает агентство (Коста-Бланка и Валенсия)
  const regionOk = (!f.city && !f.province) || isSeoRegion(f.province || null, f.city || null)
  const indexable = !f.q && f.when === 'all' && !f.price && f.page === 1 && regionOk
  const canonical = `/events${filtersToQuery({ city: f.city, province: f.city ? '' : f.province, category: f.category })}`
  return {
    title,
    description: DESCRIPTION,
    alternates: { canonical },
    robots: indexable ? undefined : { index: false, follow: true },
    openGraph: {
      title,
      description: DESCRIPTION,
      url: canonical,
      images: [{ url: '/events/opengraph-image', width: 1200, height: 630, alt: title }],
    },
    twitter: { card: 'summary_large_image', title, description: DESCRIPTION },
  }
}

function pageHref(f: EventFilters, page: number) {
  return `/events${filtersToQuery({ ...f, page })}`
}

async function Results({ searchParams }: Props) {
  const f = parseEventFilters(await searchParams)
  const today = localDate(new Date())
  const [data, ours] = await Promise.all([
    getPublicEvents(f, today),
    // Золотой блок — только на первой странице без поиска
    f.page === 1 && !f.q ? getAzukitaEvents(today, f.city || null) : Promise.resolve([]),
  ])
  const itemListSchema =
    data.events.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: TITLE,
          description: DESCRIPTION,
          url: `${SITE_URL}/events${filtersToQuery({ city: f.city, province: f.city ? '' : f.province, category: f.category })}`,
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: data.total,
            itemListElement: data.events.map((ev, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              url: `${SITE_URL}/events/${ev.slug}`,
              name: ev.title,
              ...(ev.summary_ru ? { description: truncate(ev.summary_ru, 140) } : {}),
            })),
          },
        }
      : null

  return (
    <div className="space-y-8">
      {itemListSchema && <JsonLd data={itemListSchema} />}
      <AzukitaEvents events={ours} />
      <EventFiltersBar key={filtersToQuery({ ...f, page: 1 })} initial={f} />
      {data.error ? (
        <p className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm text-zinc-400">
          Афиша скоро откроется. Загляните чуть позже!
        </p>
      ) : data.events.length === 0 ? (
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/40 p-8 text-center space-y-3">
          <p className="text-zinc-300">По этим фильтрам пока ничего нет.</p>
          <Link href="/events" className="inline-block text-xs text-amber-300 underline underline-offset-4">
            Сбросить фильтры
          </Link>
        </div>
      ) : (
        <>
          <p className="text-[10px] uppercase tracking-widest text-zinc-500">Найдено: {data.total}</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {data.events.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
          {data.pages > 1 && (
            <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Страницы">
              {f.page > 1 && (
                <Link href={pageHref(f, f.page - 1)} className="px-5 py-2.5 rounded-full border border-zinc-800 hover:border-zinc-600 text-zinc-300">
                  ← Назад
                </Link>
              )}
              <span className="text-zinc-500 text-xs">
                {f.page} из {data.pages}
              </span>
              {f.page < data.pages && (
                <Link href={pageHref(f, f.page + 1)} className="px-5 py-2.5 rounded-full border border-zinc-800 hover:border-zinc-600 text-zinc-300">
                  Дальше →
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  )
}

export default function EventsPage(props: Props) {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col">
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 py-8 md:py-12 space-y-8">
        <section className="relative overflow-hidden rounded-[2rem] border border-amber-400/30 bg-[radial-gradient(circle_at_20%_0%,#3b2f12_0%,#141210_55%,#0a0a0a_100%)] px-6 py-10 md:px-12 md:py-14 space-y-5">
          <div className="text-[10px] uppercase tracking-[0.35em] text-amber-200/80">Афиша Коста-Бланки</div>
          <h1 className="text-3xl md:text-5xl font-light tracking-wide text-amber-100">
            {EVENTS_TITLE} <span className="text-zinc-400">— Афиша Коста-Бланки</span>
          </h1>
          <p className="text-sm md:text-base text-zinc-300 max-w-2xl leading-relaxed">
            Концерты, фестивали, вечеринки, театр, выставки и детские праздники рядом с вами. Каждый день — что-то интересное.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href={EVENTS_TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 rounded-full bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs uppercase tracking-wider"
            >
              <Icon name="send" className="az-ii" /> Подписаться в Telegram
            </a>
            <Link
              href="/events/new"
              className="px-5 py-3 rounded-full border border-amber-500/50 hover:border-amber-400 text-amber-200 text-xs uppercase tracking-wider"
            >
              + Добавить мероприятие
            </Link>
          </div>
        </section>

        <section className="space-y-3"><h2 className="text-xl font-semibold text-amber-100">Подборки</h2><nav aria-label="Подборки" className="grid grid-cols-2 lg:grid-cols-4 gap-3">{COLLECTION_KINDS.map(kind=><Link key={kind} href={`/events/collections/${kind}`} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 px-4 py-4 text-sm text-amber-100 hover:border-amber-400/60">{COLLECTIONS[kind].short} →</Link>)}</nav></section>
        <Suspense fallback={<div className="py-20 text-center text-xs uppercase tracking-widest text-zinc-500">Загружаем афишу…</div>}>
          <Results searchParams={props.searchParams} />
        </Suspense>

        <AgencyLinks />

        <p className="text-[11px] text-zinc-600 leading-relaxed">
          Часть мероприятий найдена автоматически в открытых источниках (Ticketmaster, официальные городские афиши и др.).
          AZUKITA PRO не является организатором этих мероприятий и не продаёт на них билеты — проверяйте детали на официальном сайте.
        </p>
      </div>
      <Footer />
    </main>
  )
}

