import { Suspense } from 'react'
import IntlProfile, { profileMetadata } from '@/components/intl/ProfilePage'
import { IntlPage } from '@/components/intl/Shell'

type Props = { params: Promise<{ id: string }> }

export const generateMetadata = ({ params }: Props) => profileMetadata('en', params)

export default function Page({ params }: Props) {
  return (
    <IntlPage lang="en">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <IntlProfile lang="en" params={params} />
      </Suspense>
    </IntlPage>
  )
}
