import { Suspense } from 'react'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import RestaurantCabinet from '@/components/restaurant/RestaurantCabinet'
import { demoCabinet } from '@/lib/server/restaurantPreview'
export const metadata={title:'Кабинет ресторана — демо',robots:{index:false,follow:false}}
export default function Page(){return <Suspense fallback={<main className="p-8">Загрузка…</main>}><PreviewCabinet/></Suspense>}
async function PreviewCabinet(){
  await connection()
  if(process.env.VERCEL_ENV!=='preview')notFound()
  return <RestaurantCabinet previewData={demoCabinet()}/>
}
