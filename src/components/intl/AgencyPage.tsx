// Страница агентства («Организация праздников под ключ») на испанском и английском
import Link from 'next/link'
import JsonLd from '@/components/JsonLd'
import { INTL_CITIES, cityPaths } from '@/lib/intl/cities'
import { AGENCY_PATHS, HOME_PATH, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import { SITE_REGION_CITIES_ES } from '@/lib/region'
import { SITE_URL } from '@/lib/site'
import { intlMetadata } from './HomePage'
import { Enquiry, IntlPage } from './Shell'

const cities = (and: string) => `${SITE_REGION_CITIES_ES.slice(0, -1).join(', ')} ${and} ${SITE_REGION_CITIES_ES[SITE_REGION_CITIES_ES.length - 1]}`
const CITIES: Record<IntlLang, string> = { es: cities('y'), en: cities('and') }

type Text = {
  title: string; description: string; service: string; tag: string; h1: string; lead: string; cta: string
  formatsTitle: string; formats: { title: string; text: string; href?: string; more?: string }[]
  stepsTitle: string; steps: string[]; whereTitle: string; where: string
  faqTitle: string; faq: { q: string; a: string }[]; formTitle: string; formText: string
}

const TEXT: Record<IntlLang, Text> = {
  es: {
    title: 'Organización de eventos en Alicante y la Costa Blanca | AZUKITA',
    description:
      'Agencia de eventos en la Costa Blanca: organizamos bodas, cumpleaños, aniversarios y eventos de empresa en Alicante, Torrevieja, Benidorm, Altea y Valencia. Presupuesto gratis.',
    service: 'Organización de eventos en Alicante y la Costa Blanca',
    tag: 'Agencia de eventos AZUKITA',
    h1: 'Organización de eventos en Alicante y la Costa Blanca',
    lead: `Bodas, cumpleaños, aniversarios, eventos de empresa y fiestas infantiles en ${CITIES.es}. Nos encargamos de la idea, el presupuesto, el espacio, el equipo y la coordinación del día. Solo trabajamos con profesionales que hemos elegido y verificado personalmente.`,
    cta: 'Pedir presupuesto gratis',
    formatsTitle: 'Qué eventos organizamos',
    formats: [
    { title: "Bodas en la Costa Blanca", text: "Bodas junto al mar, en una finca o en un restaurante: espacio, ceremonia al aire libre, decoración, música y equipo. También si lo preparáis todo a distancia.", href: '/wedding/es', more: 'Más sobre bodas →' },
    { title: "Cumpleaños y aniversarios", text: "Una fiesta íntima o una gran celebración: espacio o villa, presentador, DJ, artistas, foto y vídeo, tarta y decoración con un mismo estilo." },
    { title: "Eventos de empresa", text: "Cenas de Navidad, team building, presentaciones y fiestas de equipo: guion, espacio, equipo técnico, presentador y espectáculo." },
    { title: "Fiestas infantiles", text: "Animadores, espectáculos, talleres y decoración para niños de todas las edades, en casa, en una villa o en un local." },
    { title: "Bautizos, comuniones y pedidas de mano", text: "Celebraciones íntimas en las que cuentan el ambiente y los detalles: buscamos el lugar, el menú, la música, el fotógrafo y la decoración." },
  ],
    stepsTitle: 'Cómo trabajamos',
    steps: [
    "Nos conocemos y hablamos de tu idea, la fecha, la ciudad, los invitados y el presupuesto.",
    "Preparamos una propuesta y un presupuesto claro: qué incluye y cuánto cuesta cada partida.",
    "Buscamos el espacio y formamos el equipo con profesionales verificados de AZUKITA PRO.",
    "Llevamos toda la preparación: contratos, horarios, ensayos, logística y trato con los proveedores.",
    "El día del evento hay un coordinador en el lugar: tú solo disfrutas con tus invitados.",
  ],
    whereTitle: 'Dónde trabajamos',
    where: `Estamos en la Costa Blanca. La mayoría de nuestros eventos son en ${CITIES.es}. Conocemos los espacios, las villas y los restaurantes de la zona y trabajamos con proveedores locales. Atendemos a tus invitados en español, inglés, ruso y ucraniano.`,
    faqTitle: 'Preguntas frecuentes',
    faq: [
    { q: "¿En qué ciudades organizáis eventos?", a: "Principalmente en la Costa Blanca y Valencia: Alicante, Torrevieja, Benidorm, Altea, Elche, Orihuela y Valencia. También en otras ciudades de España, previo acuerdo." },
    { q: "¿En qué se diferencia la organización integral de elegir yo a los profesionales?", a: "Con la organización integral, AZUKITA se encarga de todo: idea, presupuesto, espacio, equipo y coordinación del día. Si prefieres formar tu propio equipo, puedes elegir gratis a los profesionales en AZUKITA PRO." },
    { q: "¿Podemos prepararlo todo a distancia si no vivimos en España?", a: "Sí. Podéis elegir el espacio y los proveedores online; nuestro coordinador lo comprueba todo en persona y os informa en cada paso." },
    { q: "¿En qué idiomas trabajáis?", a: "En español, inglés, ruso y ucraniano. Formamos el equipo según el idioma de tus invitados." },
    { q: "¿Cómo pido un presupuesto?", a: "Rellena el formulario de esta página o escríbenos por WhatsApp. Te contactaremos, aclararemos los detalles y prepararemos un presupuesto." },
  ],
    formTitle: 'Cuéntanos tu evento',
    formText: 'Te haremos unas preguntas y prepararemos un primer presupuesto.',
  },
  en: {
    title: 'Event Planner on the Costa Blanca — Weddings & Private Parties | AZUKITA',
    description:
      'AZUKITA is a boutique event agency on the Costa Blanca, Spain. Full-service planning of weddings, birthdays, anniversaries and corporate events in Alicante, Torrevieja, Benidorm, Altea and Valencia.',
    service: 'Event planning on the Costa Blanca',
    tag: 'AZUKITA event agency',
    h1: 'Event planning on the Costa Blanca',
    lead: `Weddings, birthdays, anniversaries, corporate events and children’s parties in ${CITIES.en}. We take care of the concept, budget, venue, team and on-the-day coordination, working only with vendors we have selected and vetted ourselves.`,
    cta: 'Get a free quote',
    formatsTitle: 'Events we plan',
    formats: [
  {
    title: 'Weddings on the Costa Blanca',
    text: 'Beach, villa or restaurant weddings: venue search, outdoor ceremony, decor, entertainment and a hand-picked team. Ideal for couples planning from abroad.',
    href: '/wedding/en',
    more: 'More about our weddings →',
  },
  {
    title: 'Birthdays & anniversaries',
    text: 'From an intimate celebration to a big milestone party: venue or private villa, host, DJ, live music, photo and video, cake and styling that all match.',
  },
  {
    title: 'Corporate & business events',
    text: 'Christmas parties, team-building days, product launches and company celebrations: concept, venue, AV, host and entertainment.',
  },
  {
    title: "Children's parties",
    text: 'Entertainers, shows, workshops and decorations for kids of all ages, at home, at a villa or at a venue.',
  },
  {
    title: 'Engagements, christenings & family dinners',
    text: 'Small gatherings where atmosphere and detail matter: we find the place, menu, music, photographer and styling.',
  },
],
    stepsTitle: 'How we work',
    steps: [
  'We get to know you: your idea, date, location, number of guests and budget.',
  'You receive a concept and a transparent estimate, with every item and its price.',
  'We find the venue and build your team from vendors we have personally vetted.',
  'We run the planning: contracts, timeline, rehearsals, logistics and all vendor communication.',
  'On the day, our coordinator is on site, so you can relax and enjoy it with your guests.',
],
    whereTitle: 'Where we work',
    where: `We are based on the Costa Blanca and know its venues, villas and restaurants well. Most of our events take place in ${CITIES.en}. We work with trusted local vendors and can host your guests in English, Spanish, Russian or Ukrainian.`,
    faqTitle: 'Frequently asked questions',
    faq: [
  {
    q: 'Which areas do you cover?',
    a: `We are based on the Costa Blanca and work mainly in ${CITIES.en}. Other locations in Spain are possible on request.`,
  },
  {
    q: 'Can we plan our wedding or party remotely from the UK or elsewhere?',
    a: 'Yes. You can choose the venue and vendors online, while our coordinator checks everything in person and keeps you updated at every step.',
  },
  {
    q: 'Which languages do you work in?',
    a: 'English, Spanish, Russian and Ukrainian. We build the team around your guests’ language.',
  },
  {
    q: 'What does full-service planning include?',
    a: 'Concept, budget, venue, all vendors (host, DJ, musicians, photo and video, decor, catering), planning and on-the-day coordination. You can also choose only the parts you need.',
  },
  {
    q: 'How do I get a quote?',
    a: 'Send the enquiry form on this page or message us on WhatsApp. We will contact you, clarify the details and prepare an estimate.',
  },
],
    formTitle: 'Tell us about your event',
    formText: 'We will get back to you with a few questions and a first estimate.',
  },
}

export const agencyMetadata = (lang: IntlLang) => intlMetadata(lang, TEXT[lang].title, TEXT[lang].description, AGENCY_PATHS)

export default function IntlAgencyPage({ lang }: { lang: IntlLang }) {
  const t = TEXT[lang]
  const url = `${SITE_URL}${AGENCY_PATHS[lang]}`
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${url}#service`,
      name: t.service,
      serviceType: 'Event planning',
      url,
      inLanguage: lang,
      description: t.description,
      provider: { '@id': `${SITE_URL}/#organization` },
      areaServed: [
        { '@type': 'AdministrativeArea', name: 'Costa Blanca' },
        ...SITE_REGION_CITIES_ES.map((name) => ({ '@type': 'City', name })),
      ],
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: t.formatsTitle,
        itemListElement: t.formats.map((f) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: f.title, description: f.text } })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      url,
      inLanguage: lang,
      mainEntity: t.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: UI[lang].home, item: `${SITE_URL}${HOME_PATH[lang]}` },
        { '@type': 'ListItem', position: 2, name: t.service, item: url },
      ],
    },
  ]

  return (
    <IntlPage lang={lang}>
      <JsonLd data={schema} />
        <section className="relative overflow-hidden rounded-[2rem] border border-amber-400/30 bg-[radial-gradient(circle_at_20%_0%,#3b2f12_0%,#141210_55%,#0a0a0a_100%)] px-6 py-10 md:px-12 md:py-14 space-y-5">
          <p className="text-xs text-amber-200/80">{t.tag}</p>
          <h1 className="text-3xl md:text-5xl font-light tracking-wide text-amber-100 leading-tight">{t.h1}</h1>
          <p className="text-sm md:text-base text-zinc-300 max-w-3xl leading-relaxed">{t.lead}</p>
          <a href="#enquiry" className="az-btn is-pri">{t.cta}</a>
        </section>

        <section aria-labelledby="formats-title" className="space-y-5">
          <h2 id="formats-title" className="text-xl md:text-2xl font-light text-amber-100">{t.formatsTitle}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {t.formats.map((f) => (
              <article key={f.title} className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-3">
                <h3 className="text-lg text-amber-100">{f.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{f.text}</p>
                {f.href && (
                  <Link href={f.href} hrefLang={lang} className="inline-block text-xs text-amber-300 underline underline-offset-4">
                    {f.more}
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="steps-title" className="space-y-5">
          <h2 id="steps-title" className="text-xl md:text-2xl font-light text-amber-100">{t.stepsTitle}</h2>
          <ol className="space-y-3">
            {t.steps.map((s, i) => (
              <li key={s} className="flex gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 text-sm text-zinc-300">
                <span className="shrink-0 w-7 h-7 rounded-full bg-amber-500 text-zinc-950 font-bold flex items-center justify-center text-xs">{i + 1}</span>
                <span className="leading-relaxed">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="cities-title" className="space-y-4">
          <h2 id="cities-title" className="text-xl md:text-2xl font-light text-amber-100">{t.whereTitle}</h2>
          <p className="text-sm text-zinc-300 leading-relaxed max-w-3xl">{t.where}</p>
          <ul className="flex flex-wrap gap-2">
            {INTL_CITIES.map((c) => (
              <li key={c.slug}>
                <Link href={cityPaths(c.slug)[lang]} hrefLang={lang} className="inline-block rounded-full border border-zinc-700 px-4 py-2 text-sm text-zinc-200 hover:border-amber-400 hover:text-amber-300 transition">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <Enquiry lang={lang} title={t.formTitle} text={t.formText} />

        <section aria-labelledby="faq-title" className="space-y-4">
          <h2 id="faq-title" className="text-xl md:text-2xl font-light text-amber-100">{t.faqTitle}</h2>
          <div className="space-y-3">
            {t.faq.map((f) => (
              <details key={f.q} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                <summary className="cursor-pointer text-zinc-100 font-medium">{f.q}</summary>
                <p className="mt-3 text-sm text-zinc-400 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
    </IntlPage>
  )
}
