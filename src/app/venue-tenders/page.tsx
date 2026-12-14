import { Suspense } from 'react'
import { connection } from 'next/server'
import Link from 'next/link'
import { bookingContext } from '@/lib/server/restaurantBookings'
import { demoBookingData } from '@/lib/server/restaurantPreview'
import { ClientVenuePanel } from '@/components/restaurant/BookingPanels'
export default function Page({searchParams}:{searchParams:Promise<{demo?:string}>}){return <Suspense fallback={<main className="p-8">Загрузка…</main>}><Content searchParams={searchParams}/></Suspense>}
async function Content({searchParams}:{searchParams:Promise<{demo?:string}>}){
 await connection()
 if(process.env.VERCEL_ENV==='preview'&&(await searchParams).demo==='1')return <ClientVenuePanel demo={demoBookingData()}/>
 const ctx=await bookingContext()
 if(!ctx)return <main className="p-8"><Link href="/auth?next=%2Fvenue-tenders">Войдите как клиент, чтобы создать тендер на зал</Link></main>
 if(ctx.role!=='client')return <main className="p-8">Тендеры на зал доступны клиентам.</main>
 return <ClientVenuePanel/>
}
