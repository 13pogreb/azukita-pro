import { Suspense } from 'react'
import IntlCategory, { categoryMetadata, categoryParams } from '@/components/intl/CategoryPage'
import { IntlPage } from '@/components/intl/Shell'

type Props = { params: Promise<{ slug: string }> }

export const generateStaticParams = () => categoryParams('es')
export const generateMetadata = ({ params }: Props) => categoryMetadata('es', params)

export default function Page({ params }: Props) {
  return (
    <IntlPage lang="es">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <IntlCategory lang="es" params={params} />
      </Suspense>
    </IntlPage>
  )
}
