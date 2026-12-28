import IntlAgencyPage, { agencyMetadata } from '@/components/intl/AgencyPage'

export const metadata = agencyMetadata('en')

export default function Page() {
  return <IntlAgencyPage lang="en" />
}
