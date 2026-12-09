import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Спасибо за покупку — AZUKITA Digital',
  robots: { index: false, follow: false },
}

export default function DigitalSuccessLayout({ children }: { children: React.ReactNode }) {
  return children
}
