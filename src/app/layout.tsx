import type { Metadata, Viewport } from 'next'
import './globals.css'
import GoogleAnalytics from '@/components/GoogleAnalytics'
import CookieBanner from '@/components/CookieBanner'
import InstallApp from '@/components/InstallApp'
import SiteHeader from '@/components/nav/SiteHeader'
import PageNav from '@/components/nav/PageNav'
import { HeaderFallback } from '@/components/nav/HeaderFallback'
import JsonLd from '@/components/JsonLd'
import { Suspense } from 'react'
import SideNav from '@/components/nav/SideNav'
import BottomNav from '@/components/nav/BottomNav'
import Toaster from '@/components/ui/Toaster'
import { THEME_SCRIPT } from '@/components/ui/theme'
import { HTML_LANG_SCRIPT } from '@/lib/intl/core'
import { SITE_NAME, SITE_URL } from '@/lib/site'
import { AGENCY_PATH } from '@/lib/agency'
import { SITE_REGION_CITIES_ES } from '@/lib/region'

const DEFAULT_TITLE = 'AZUKITA PRO — ивент-агентство и проверенные специалисты на Коста-Бланке'
const DEFAULT_DESCRIPTION =
  'Организация свадеб и праздников под ключ на Коста-Бланке (Аликанте, Торревьеха, Бенидорм, Алтея, Валенсия) и специалисты, которых мы отобрали сами: ведущие, DJ, фотографы, видеографы, декораторы и артисты. Каждую анкету проверяем вручную.'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: DEFAULT_TITLE, template: `%s | ${SITE_NAME}` },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'ru_RU',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: '/',
  },
  twitter: { card: 'summary_large_image', title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION },
  // Приложение на iPhone: запуск на весь экран, название под иконкой
  appleWebApp: { capable: true, title: 'AZUKITA', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: '#0a0a0a',
  viewportFit: 'cover',
}

const GLOBAL_SCHEMA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      // Агентство как локальный бизнес (EventPlanner — подвид LocalBusiness).
      // Адрес и часы работы должны совпадать с карточкой Google Business Profile.
      '@type': ['Organization', 'EventPlanner'],
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      alternateName: ['AZUKITA', 'AZUKITA Wedding', 'Azukita Market'],
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
      image: `${SITE_URL}/opengraph-image`,
      description: DEFAULT_DESCRIPTION,
      telephone: '+34-641-551-245',
      priceRange: '€€',
      // Как в карточке Google: круглосуточно, без выходных
      openingHoursSpecification: {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: '00:00',
        closes: '23:59',
      },
      address: {
        '@type': 'PostalAddress',
        addressRegion: 'Alicante',
        addressCountry: 'ES',
      },
      areaServed: [
        { '@type': 'AdministrativeArea', name: 'Costa Blanca' },
        ...SITE_REGION_CITIES_ES.map((name) => ({ '@type': 'City', name })),
      ],
      makesOffer: {
        '@type': 'Offer',
        itemOffered: { '@id': `${SITE_URL}${AGENCY_PATH}#service` },
      },
      sameAs: [
        'https://t.me/+cWcWPCBy92djZDdi',
        'https://www.youtube.com/@moiludimedia',
        'https://www.instagram.com/azukita.wedding/',
        // Карточка AZUKITA Wedding в Google Maps (Google Business Profile)
        'https://share.google/MH46rjFRf6ataCk5Q',
      ],
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+34-641-551-245',
        contactType: 'customer support',
        availableLanguage: ['Russian', 'Spanish', 'Ukrainian', 'English'],
        areaServed: 'ES',
      },
      knowsAbout: [
        'Организация свадеб на Коста-Бланке',
        'Организация праздников и корпоративов под ключ в Аликанте и Торревьехе',
        'Ведущие и MC',
        'DJ и музыкальное сопровождение мероприятий',
        'Свадебная фотография и видеография',
        'Декор и флористика',
        'Афиша событий Коста-Бланки',
        'Курсы и сценарии для event-индустрии',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: DEFAULT_DESCRIPTION,
      inLanguage: 'ru',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="ru"
      className="h-full antialiased"
      // Скрипт темы добавляет класс light до загрузки React
      suppressHydrationWarning
    >
      <body className="az min-h-full flex flex-col bg-[#0a0a0a] text-zinc-100">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: HTML_LANG_SCRIPT }} />
        <JsonLd data={GLOBAL_SCHEMA} />
        <GoogleAnalytics />
        <Suspense fallback={null}>
          <CookieBanner />
        </Suspense>
        <Suspense fallback={<HeaderFallback />}>
          <SiteHeader />
        </Suspense>
        <div className="az-body">
          <Suspense fallback={<div className="az-side" />}>
            <SideNav />
          </Suspense>
          <div className="az-main">
            <Suspense fallback={null}>
              <PageNav />
            </Suspense>
            {children}
          </div>
        </div>
        <Suspense fallback={null}>
          <BottomNav />
        </Suspense>
        <Toaster />
        <Suspense fallback={null}>
          <InstallApp />
        </Suspense>
      </body>
    </html>
  )
}