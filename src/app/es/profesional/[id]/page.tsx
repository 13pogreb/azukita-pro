import { Suspense } from 'react'
import IntlProfile, { profileMetadata } from '@/components/intl/ProfilePage'
import { IntlPage } from '@/components/intl/Shell'

type Props = { params: Promise<{ id: string }> }

export const generateMetadata = ({ params }: Props) => profileMetadata('es', params)

export default function Page({ params }: Props) {
  return (
    <IntlPage lang="es">
      <Suspense fallback={<div className="min-h-[60vh]" />}>
        <IntlProfile lang="es" params={params} />
      </Suspense>
    </IntlPage>
  )
}
