import IntlHome, { homeMetadata } from '@/components/intl/HomePage'

export const metadata = homeMetadata('en')

export default function Page() {
  return <IntlHome lang="en" />
}
