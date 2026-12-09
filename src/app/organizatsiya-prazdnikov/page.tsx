import type { Metadata } from 'next'
import Link from 'next/link'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import TurnkeySection from '@/components/TurnkeySection'
import { getPublicAzukitaProfile, getPublicMemberships } from '@/lib/server/publicData'
import AgencyLangSwitch from '@/components/AgencyLangSwitch'
import { AGENCY_ALTERNATES, AGENCY_PATH } from '@/lib/agency'
import { categoryBySlug } from '@/lib/categories'
import { SITE_REGION_CITIES } from '@/lib/region'
import { SITE_URL } from '@/lib/site'

// Отдельная посадочная страница агентства: «Организация праздников под ключ на Коста-Бланке».
// Раньше услуга жила только в блоке /#turnkey на главной, а якоря Google не индексирует.

const TITLE = 'Организация праздников под ключ на Коста-Бланке — ивент-агентство AZUKITA'
const DESCRIPTION =
  'Ивент-агентство AZUKITA: организация свадеб, дней рождения, юбилеев и корпоративов под ключ в Аликанте, Торревьехе, Бенидорме, Алтее и Валенсии. Концепция, смета, площадка, команда и координация в день события.'

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: AGENCY_PATH, languages: AGENCY_ALTERNATES },
  openGraph: {
    type: 'website',
    title: TITLE,
    description: DESCRIPTION,
    url: AGENCY_PATH,
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA — организация праздников под ключ' }],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
}

const FORMATS: { title: string; text: string; href?: string }[] = [
  {
    title: 'Свадьба на Коста-Бланке',
    text: 'Свадьба у моря, на вилле или в ресторане: площадка, выездная церемония, декор, программа и команда. Работаем и с парами, которые готовятся удалённо.',
    href: '/wedding',
  },
  {
    title: 'День рождения и юбилей',
    text: 'Праздник для близких или большой юбилей: площадка или вилла, ведущий, DJ, артисты, фото и видео, торт и декор в одном стиле.',
  },
  {
    title: 'Корпоратив и бизнес-событие',
    text: 'Новогодние корпоративы, тимбилдинги, презентации и вечеринки для команды: сценарий, площадка, техника, ведущий и шоу-программа.',
  },
  {
    title: 'Детский праздник',
    text: 'Аниматоры, шоу-программы, мастер-классы и оформление для детей разного возраста, дома, на вилле или на площадке.',
  },
  {
    title: 'Семейный ужин, крестины, помолвка',
    text: 'Камерные события, где важны атмосфера и детали: подберём место, меню, музыку, фотографа и оформление.',
  },
]

const STEPS = [
  'Знакомимся и обсуждаем идею, дату, город, количество гостей и бюджет.',
  'Готовим концепцию и прозрачную смету: что входит, сколько стоит каждая позиция.',
  'Подбираем площадку и собираем команду из проверенных специалистов витрины AZUKITA PRO.',
  'Ведём всю подготовку: договоры, тайминг, репетиции, логистика, связь с подрядчиками.',
  'В день события координатор на месте: вы отдыхаете вместе с гостями.',
]

const FAQ: { q: string; a: string }[] = [
  {
    q: 'В каких городах вы организуете праздники?',
    a: `Основной регион — Коста-Бланка и Валенсия: ${SITE_REGION_CITIES.join(', ')}. По договорённости работаем и в других городах Испании.`,
  },
  {
    q: 'Чем организация под ключ отличается от самостоятельного подбора специалистов?',
    a: 'При организации под ключ агентство AZUKITA берёт на себя всё: концепцию, смету, площадку, команду и координацию в день события. Если хотите собрать команду сами, можно бесплатно выбрать специалистов в витрине AZUKITA PRO, отправить заявку или запустить быстрый тендер.',
  },
  {
    q: 'Можно ли подготовить праздник удалённо, если мы живём не в Испании?',
    a: 'Да. Площадку и подрядчиков можно выбрать онлайн, а координатор на месте проверяет всё лично и держит вас в курсе на каждом этапе.',
  },
  {
    q: 'На каком языке вы работаете?',
    a: 'На русском, украинском, испанском и английском. Команда подбирается под язык гостей.',
  },
  {
    q: 'Как оставить заявку?',
    a: 'Нажмите «Оставить заявку» на этой странице или напишите в WhatsApp. Мы свяжемся с вами, уточним детали и подготовим расчёт.',
  },
]

const SPECIALIST_SLUGS = ['vedushchiy', 'dj', 'fotograf', 'videograf', 'dekorator', 'ploshchadka', 'keytering', 'artist', 'koordinator', 'animator']

export default async function AgencyPage() {
  const [azukitaProfile, memberships] = await Promise.all([getPublicAzukitaProfile(), getPublicMemberships()])
  const cats = SPECIALIST_SLUGS.map((s) => categoryBySlug(s)).filter((c): c is NonNullable<typeof c> => !!c)
  const url = `${SITE_URL}${AGENCY_PATH}`

  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${url}#service`,
      name: 'Организация праздников и мероприятий под ключ',
      serviceType: 'Event planning',
      url,
      description: DESCRIPTION,
      provider: { '@id': `${SITE_URL}/#organization` },
      areaServed: SITE_REGION_CITIES.map((name) => ({ '@type': 'City', name })),
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Форматы мероприятий',
        itemListElement: FORMATS.map((f) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: f.title, description: f.text } })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      url,
      mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Организация праздников под ключ', item: url },
      ],
    },
  ]

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col">
      <JsonLd data={schema} />
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 py-8 md:py-12 space-y-12">
        <AgencyLangSwitch current="ru" />
        <section className="relative overflow-hidden rounded-[2rem] border border-amber-400/30 bg-[radial-gradient(circle_at_20%_0%,#3b2f12_0%,#141210_55%,#0a0a0a_100%)] px-6 py-10 md:px-12 md:py-14 space-y-5">
          <p className="text-[10px] uppercase tracking-[0.35em] text-amber-200/80">Ивент-агентство AZUKITA</p>
          <h1 className="text-3xl md:text-5xl font-light tracking-wide text-amber-100 leading-tight">
            Организация праздников под ключ на Коста-Бланке
          </h1>
          <p className="text-sm md:text-base text-zinc-300 max-w-3xl leading-relaxed">
            Свадьбы, дни рождения, юбилеи, корпоративы и детские праздники в {SITE_REGION_CITIES.slice(0, -1).join(', ')} и{' '}
            {SITE_REGION_CITIES[SITE_REGION_CITIES.length - 1]}. Берём на себя концепцию, смету, площадку, команду и
            координацию в день события. Команду собираем из специалистов, которых отобрали сами и проверили вручную.
          </p>
        </section>

        <section aria-labelledby="formats-title" className="space-y-5">
          <h2 id="formats-title" className="text-xl md:text-2xl font-light text-amber-100">Какие события мы организуем</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FORMATS.map((f) => (
              <article key={f.title} className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-3">
                <h3 className="text-lg text-amber-100">{f.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{f.text}</p>
                {f.href && (
                  <Link href={f.href} className="inline-block text-xs text-amber-300 underline underline-offset-4">
                    Подробнее о свадьбах →
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>

        <TurnkeySection azukitaProfile={azukitaProfile} azukitaMembership={azukitaProfile ? memberships[azukitaProfile.id] : null} />

        <section aria-labelledby="steps-title" className="space-y-5">
          <h2 id="steps-title" className="text-xl md:text-2xl font-light text-amber-100">Как мы работаем</h2>
          <ol className="space-y-3">
            {STEPS.map((s, i) => (
              <li key={s} className="flex gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-sm text-zinc-300">
                <span className="shrink-0 w-7 h-7 rounded-full bg-amber-500 text-zinc-950 font-bold flex items-center justify-center text-xs">{i + 1}</span>
                <span className="leading-relaxed">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="cities-title" className="space-y-4">
          <h2 id="cities-title" className="text-xl md:text-2xl font-light text-amber-100">Где мы работаем</h2>
          <p className="text-sm text-zinc-300 leading-relaxed max-w-3xl">
            Агентство базируется на Коста-Бланке. Чаще всего организуем события в городах: {SITE_REGION_CITIES.join(', ')}.
            Знаем площадки, виллы и рестораны региона и работаем с местными подрядчиками.
          </p>
          <p className="text-sm text-zinc-400">
            Ищете, куда сходить в регионе? Загляните в{' '}
            <Link href="/events?city=Torrevieja" className="text-amber-300 underline underline-offset-4">афишу Торревьехи</Link>,{' '}
            <Link href="/events?city=Alicante" className="text-amber-300 underline underline-offset-4">Аликанте</Link> и{' '}
            <Link href="/events?city=Benidorm" className="text-amber-300 underline underline-offset-4">Бенидорма</Link>.
          </p>
        </section>

        <section aria-labelledby="team-title" className="space-y-4">
          <h2 id="team-title" className="text-xl md:text-2xl font-light text-amber-100">Специалисты в нашей команде</h2>
          <ul className="flex flex-wrap gap-2">
            {cats.map((c) => (
              <li key={c.slug}>
                <Link href={`/specialists/${c.slug}`} className="inline-block px-4 py-2 rounded-full border border-zinc-700 hover:border-zinc-500 text-sm text-zinc-300">
                  {c.plural}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="faq-title" className="space-y-4">
          <h2 id="faq-title" className="text-xl md:text-2xl font-light text-amber-100">Частые вопросы</h2>
          <div className="space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 group">
                <summary className="cursor-pointer text-zinc-100 font-medium">{f.q}</summary>
                <p className="mt-3 text-sm text-zinc-400 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
      <Footer />
    </main>
  )
}
