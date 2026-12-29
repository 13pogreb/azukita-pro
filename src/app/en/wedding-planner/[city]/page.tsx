import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import IntlCity, { cityMetadata, cityParams } from '@/components/intl/CityPage'
import { findCity } from '@/lib/intl/cities'

type Props = { params: Promise<{ city: string }> }

export const generateStaticParams = cityParams
export const generateMetadata = ({ params }: Props) => cityMetadata('en', params)

export default async function Page({ params }: Props) {
  // Неизвестный город: настоящий ответ 404, а не пустая страница
  if (!findCity((await params).city)) notFound()
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <IntlCity lang="en" params={params} />
    </Suspense>
  )
}
