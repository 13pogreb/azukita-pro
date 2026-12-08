import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Тендер',
  robots: { index: false, follow: false },
}

export default function TenderDetailLayout({ children }: { children: React.ReactNode }) {
  return children
}
