import IntlHome, { homeMetadata } from '@/components/intl/HomePage'

export const metadata = homeMetadata('es')

export default function Page() {
  return <IntlHome lang="es" />
}
