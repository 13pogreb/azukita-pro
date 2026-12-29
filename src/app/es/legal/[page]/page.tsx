import { Suspense } from 'react'
import LegalPage, { legalMetadata, legalParams } from '@/components/intl/LegalPage'
import { IntlPage } from '@/components/intl/Shell'

type Props = { params: Promise<{ page: string }> }

export const generateStaticParams = () => legalParams('es')
export const generateMetadata = ({ params }: Props) => legalMetadata('es', params)

export default function Page({ params }: Props) {
  return (
    <IntlPage lang="es">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <LegalPage lang="es" params={params} />
      </Suspense>
    </IntlPage>
  )
}
