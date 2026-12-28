import { Suspense } from 'react'
import IntlCategory, { categoryMetadata, categoryParams } from '@/components/intl/CategoryPage'
import { IntlPage } from '@/components/intl/Shell'

type Props = { params: Promise<{ slug: string }> }

export const generateStaticParams = () => categoryParams('en')
export const generateMetadata = ({ params }: Props) => categoryMetadata('en', params)

export default function Page({ params }: Props) {
  return (
    <IntlPage lang="en">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <IntlCategory lang="en" params={params} />
      </Suspense>
    </IntlPage>
  )
}
