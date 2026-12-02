import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import { getPublicSpecialists } from '@/lib/server/publicData'

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

export default async function Home() {
  const specialists = await getPublicSpecialists()
  return <HomeClient initialSpecialists={specialists} />
}
