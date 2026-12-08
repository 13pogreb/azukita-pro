import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Добавить мероприятие в афишу',
  robots: { index: false, follow: false },
}

export default function NewEventLayout({ children }: { children: React.ReactNode }) {
  return children
}
