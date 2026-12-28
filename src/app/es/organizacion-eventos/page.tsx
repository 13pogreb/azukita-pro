import IntlAgencyPage, { agencyMetadata } from '@/components/intl/AgencyPage'

export const metadata = agencyMetadata('es')

export default function Page() {
  return <IntlAgencyPage lang="es" />
}
