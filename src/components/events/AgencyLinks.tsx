import Link from 'next/link'
import { categoryBySlug } from '@/lib/categories'
import { AGENCY_PATH } from '@/lib/agency'
import { EVENT_TO_SPECIALIST_SLUGS, cityRu, isEventCategory } from '@/lib/events'

// Блок «Планируете свой праздник?» на афише: ведёт посетителей афиши
// на услуги агентства, свадьбы и подходящие категории витрины специалистов.
export default function AgencyLinks({ category, city }: { category?: string | null; city?: string | null }) {
  const slugs = isEventCategory(category) ? EVENT_TO_SPECIALIST_SLUGS[category] : ['vedushchiy', 'dj', 'fotograf']
  const cats = slugs.map((s) => categoryBySlug(s)).filter((c): c is NonNullable<typeof c> => !!c)
  const where = city ? ` в ${cityRu(city)}` : ' на Коста-Бланке'

  return (
    <section
      aria-labelledby="agency-links-title"
      className="rounded-[2rem] border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-zinc-900/80 to-zinc-950 p-6 md:p-8 space-y-5"
    >
      <div className="space-y-2">
        <p className="text-[10px] uppercase tracking-[0.25em] text-amber-400">Агентство AZUKITA</p>
        <h2 id="agency-links-title" className="text-xl md:text-2xl font-light text-amber-100">
          Планируете свой праздник{where}?
        </h2>
        <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
          Свадьба, день рождения, юбилей или корпоратив: возьмём организацию под ключ или поможем собрать команду из
          проверенных специалистов Коста-Бланки.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href={AGENCY_PATH} className="px-5 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider">
          Организация под ключ
        </Link>
        <Link href="/wedding" className="px-5 py-3 rounded-full border border-amber-500/50 hover:border-amber-400 text-amber-200 text-xs uppercase tracking-wider">
          Свадьба на Коста-Бланке
        </Link>
      </div>
      {cats.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] uppercase tracking-widest text-zinc-500">Специалисты для вашего события</p>
          <ul className="flex flex-wrap gap-2">
            {cats.map((c) => (
              <li key={c.slug}>
                <Link href={`/specialists/${c.slug}`} className="inline-block px-3 py-1.5 rounded-full border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-300">
                  {c.plural}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
