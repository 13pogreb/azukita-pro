import { WeddingPageFor, weddingMetadata } from './WeddingShell'

export const metadata = weddingMetadata('ru')

export default function WeddingPage() {
  return <WeddingPageFor lang="ru" />
}
