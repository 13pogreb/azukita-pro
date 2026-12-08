import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import GoogleAnalytics from '@/components/GoogleAnalytics'
import InstallApp from '@/components/InstallApp'
import SiteHeader from '@/components/nav/SiteHeader'
import PageNav from '@/components/nav/PageNav'
import { HeaderFallback } from '@/components/nav/HeaderFallback'
import JsonLd from '@/components/JsonLd'
import { Suspense } from 'react'
import { SITE_NAME, SITE_URL } from '@/lib/site'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

const DEFAULT_TITLE = 'AZUKITA PRO — ведущие, DJ и ивент-специалисты по всей Испании'
const DEFAULT_DESCRIPTION =
  'Организация праздников под ключ от агентства AZUKITA и специалисты, которых мы отобрали сами: ведущие, DJ, фотографы, видеографы, декораторы и артисты по всей Испании. Каждую анкету проверяем вручную.'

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
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      alternateName: 'Azukita Market',
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
      description: DEFAULT_DESCRIPTION,
      areaServed: {
        '@type': 'Country',
        name: 'Spain',
      },
      sameAs: [
        'https://t.me/+cWcWPCBy92djZDdi',
        'https://www.youtube.com/@moiludimedia',
      ],
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+34-641-551-245',
        contactType: 'customer support',
        availableLanguage: ['Russian', 'Spanish', 'Ukrainian', 'English'],
        areaServed: 'ES',
      },
      knowsAbout: [
        'Ведущие и MC в Испании',
        'DJ и музыкальное сопровождение мероприятий',
        'Свадебная фотография и видеография в Испании',
        'Организация свадеб и частных праздников',
        'Декор и флористика',
        'Афиша событий Испании',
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#0a0a0a] text-zinc-100">
        <JsonLd data={GLOBAL_SCHEMA} />
        <GoogleAnalytics />
        <Suspense fallback={<HeaderFallback />}>
          <SiteHeader />
        </Suspense>
        <Suspense fallback={null}>
          <PageNav />
        </Suspense>
        {children}
        <Suspense fallback={null}>
          <InstallApp />
        </Suspense>
      </body>
    </html>
  )
}