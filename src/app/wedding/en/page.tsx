import { WeddingPageFor, weddingMetadata } from '../WeddingShell'

export const metadata = weddingMetadata('en')

export default function WeddingPage() {
  return <WeddingPageFor lang="en" />
}
