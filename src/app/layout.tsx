import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import GoogleAnalytics from '@/components/GoogleAnalytics'
import InstallApp from '@/components/InstallApp'
import SiteHeader from '@/components/nav/SiteHeader'
import PageNav from '@/components/nav/PageNav'
import { HeaderFallback } from '@/components/nav/HeaderFallback'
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

const DEFAULT_TITLE = 'AZUKITA PRO — ведущие, DJ и ивент-специалисты на Costa Blanca'
const DEFAULT_DESCRIPTION =
  'Ведущие, DJ, фотографы, видеографы, организаторы, декораторы и артисты на Costa Blanca: Аликанте, Бенидорм, Торревьеха. Подбор специалистов, пакеты услуг и заявки онлайн.'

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