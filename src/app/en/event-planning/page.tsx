import type { Metadata } from 'next'
import Link from 'next/link'
import Footer from '@/components/Footer'
import JsonLd from '@/components/JsonLd'
import AgencyLangSwitch from '@/components/AgencyLangSwitch'
import EnquiryFormEn from '@/components/EnquiryFormEn'
import { AGENCY_ALTERNATES, AGENCY_PATH_EN } from '@/lib/agency'
import { SITE_REGION_CITIES_ES } from '@/lib/region'
import { SITE_URL } from '@/lib/site'

// English version of the agency landing page («Организация праздников под ключ»).
// Linked with the Russian page via hreflang; x-default points here.

const TITLE = 'Event Planner on the Costa Blanca — Weddings & Private Parties | AZUKITA'
const DESCRIPTION =
  'AZUKITA is a boutique event agency on the Costa Blanca, Spain. Full-service planning of weddings, birthdays, anniversaries and corporate events in Alicante, Torrevieja, Benidorm, Altea and Valencia.'

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: AGENCY_PATH_EN, languages: AGENCY_ALTERNATES },
  openGraph: {
    type: 'website',
    locale: 'en_GB',
    title: TITLE,
    description: DESCRIPTION,
    url: AGENCY_PATH_EN,
    images: [{ url: '/wedding-assets/img_0971.jpg', alt: 'AZUKITA — event planning on the Costa Blanca' }],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
}

const CITIES = SITE_REGION_CITIES_ES

const FORMATS: { title: string; text: string; href?: string; more?: string }[] = [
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
]

const STEPS = [
  'We get to know you: your idea, date, location, number of guests and budget.',
  'You receive a concept and a transparent estimate, with every item and its price.',
  'We find the venue and build your team from vendors we have personally vetted.',
  'We run the planning: contracts, timeline, rehearsals, logistics and all vendor communication.',
  'On the day, our coordinator is on site, so you can relax and enjoy it with your guests.',
]

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Which areas do you cover?',
    a: `We are based on the Costa Blanca and work mainly in ${CITIES.slice(0, -1).join(', ')} and ${CITIES[CITIES.length - 1]}. Other locations in Spain are possible on request.`,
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
]

export default function EventPlanningEnPage() {
  const url = `${SITE_URL}${AGENCY_PATH_EN}`
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'Service',
      '@id': `${url}#service`,
      name: 'Event planning on the Costa Blanca',
      serviceType: 'Event planning',
      url,
      inLanguage: 'en',
      description: DESCRIPTION,
      provider: { '@id': `${SITE_URL}/#organization` },
      areaServed: [
        { '@type': 'AdministrativeArea', name: 'Costa Blanca' },
        ...CITIES.map((name) => ({ '@type': 'City', name })),
      ],
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: 'Event types',
        itemListElement: FORMATS.map((f) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: f.title, description: f.text } })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      url,
      inLanguage: 'en',
      mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'AZUKITA', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'Event planning', item: url },
      ],
    },
  ]

  return (
    <main lang="en" className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col">
      <JsonLd data={schema} />
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-6 py-8 md:py-12 space-y-12">
        <AgencyLangSwitch current="en" />

        <section className="relative overflow-hidden rounded-[2rem] border border-amber-400/30 bg-[radial-gradient(circle_at_20%_0%,#3b2f12_0%,#141210_55%,#0a0a0a_100%)] px-6 py-10 md:px-12 md:py-14 space-y-5">
          <p className="text-[10px] uppercase tracking-[0.35em] text-amber-200/80">AZUKITA event agency</p>
          <h1 className="text-3xl md:text-5xl font-light tracking-wide text-amber-100 leading-tight">
            Event planning on the Costa Blanca
          </h1>
          <p className="text-sm md:text-base text-zinc-300 max-w-3xl leading-relaxed">
            Weddings, birthdays, anniversaries, corporate events and children’s parties in {CITIES.slice(0, -1).join(', ')} and{' '}
            {CITIES[CITIES.length - 1]}. We take care of the concept, budget, venue, team and on-the-day coordination,
            working only with vendors we have selected and vetted ourselves.
          </p>
          <a href="#enquiry" className="inline-block px-6 py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-full">
            Get a free quote
          </a>
        </section>

        <section aria-labelledby="formats-title" className="space-y-5">
          <h2 id="formats-title" className="text-xl md:text-2xl font-light text-amber-100">Events we plan</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FORMATS.map((f) => (
              <article key={f.title} className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-3">
                <h3 className="text-lg text-amber-100">{f.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{f.text}</p>
                {f.href && (
                  <Link href={f.href} hrefLang="en" className="inline-block text-xs text-amber-300 underline underline-offset-4">
                    {f.more}
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="steps-title" className="space-y-5">
          <h2 id="steps-title" className="text-xl md:text-2xl font-light text-amber-100">How we work</h2>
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
          <h2 id="cities-title" className="text-xl md:text-2xl font-light text-amber-100">Where we work</h2>
          <p className="text-sm text-zinc-300 leading-relaxed max-w-3xl">
            We are based on the Costa Blanca and know its venues, villas and restaurants well. Most of our events take place in{' '}
            {CITIES.join(', ')}. We work with trusted local vendors and can host your guests in English, Spanish, Russian or Ukrainian.
          </p>
        </section>

        <section id="enquiry" aria-labelledby="enquiry-title" className="scroll-mt-24 rounded-[2rem] border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-zinc-900/80 to-zinc-950 p-6 md:p-8 space-y-5">
          <div className="space-y-2">
            <h2 id="enquiry-title" className="text-xl md:text-2xl font-light text-amber-100">Tell us about your event</h2>
            <p className="text-sm text-zinc-400">We will get back to you with a few questions and a first estimate.</p>
          </div>
          <EnquiryFormEn />
        </section>

        <section aria-labelledby="faq-title" className="space-y-4">
          <h2 id="faq-title" className="text-xl md:text-2xl font-light text-amber-100">Frequently asked questions</h2>
          <div className="space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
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
