import { Suspense } from 'react'
import LegalPage, { legalMetadata, legalParams } from '@/components/intl/LegalPage'
import { IntlPage } from '@/components/intl/Shell'

type Props = { params: Promise<{ page: string }> }

export const generateStaticParams = () => legalParams('en')
export const generateMetadata = ({ params }: Props) => legalMetadata('en', params)

export default function Page({ params }: Props) {
  return (
    <IntlPage lang="en">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <LegalPage lang="en" params={params} />
      </Suspense>
    </IntlPage>
  )
}
