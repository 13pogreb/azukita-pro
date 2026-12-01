import type { Metadata } from 'next'
import { Geist_Mono, Inter, Playfair_Display } from 'next/font/google'
import './globals.css'
import GoogleAnalytics from '@/components/GoogleAnalytics'

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin', 'cyrillic'],
})

const playfair = Playfair_Display({
  variable: '--font-playfair',
  subsets: ['latin', 'cyrillic'],
  weight: ['500', '600', '700'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'AZUKITA PRO — Маркетплейс ивент-специалистов и артистов',
  description:
    'Ведущие, DJ, фотографы, видеографы, организаторы, декораторы и артисты на Costa Blanca. Подбор специалистов, пакеты услуг и заявки онлайн.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="ru"
      className={`${inter.variable} ${playfair.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#0a0a0a] text-zinc-100">
        <GoogleAnalytics />
        {children}
      </body>
    </html>
  )
}