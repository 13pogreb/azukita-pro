import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import { getPublicMemberships, getPublicSpecialists } from '@/lib/server/publicData'

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

export default async function Home() {
  const [specialists, memberships] = await Promise.all([getPublicSpecialists(), getPublicMemberships()])
  return <HomeClient initialSpecialists={specialists} initialMemberships={memberships} />
}
