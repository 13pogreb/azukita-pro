import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import type { Metadata } from 'next'
import Footer from '@/components/Footer'
import EventCard from '@/components/events/EventCard'
import { COLLECTIONS, COLLECTION_KINDS, isCollectionKind, rangeLabel } from '@/lib/eventCollections'
import { getCollection, collectionPath } from '@/lib/server/events/collections'
type Props={params:Promise<{kind:string}>,searchParams:Promise<{date?:string|string[]}>}
export async function generateMetadata({params,searchParams}:Props):Promise<Metadata>{
  const {kind}=await params;if(!isCollectionKind(kind))return {title:'Подборки афиши',robots:{index:false}}
  const {date}=await searchParams
  return {title:COLLECTIONS[kind].title+' — Афиша Коста-Бланки',description:COLLECTIONS[kind].description,alternates:{canonical:collectionPath(kind)},robots:date?{index:false,follow:true}:undefined}
}
async function Content({params,searchParams}:Props){
  await connection()
  const {kind}=await params;if(!isCollectionKind(kind))notFound()
  const {date}=await searchParams
  const data=await getCollection(kind,typeof date==='string'?date:undefined)
  return <main className="min-h-screen bg-[#0a0a0a] text-zinc-100">
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-10 md:py-14 space-y-8">
      <Link href="/events" className="text-sm text-amber-300 hover:underline">← Вся афиша</Link>
      <header className="rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#32280e] to-zinc-950 p-7 md:p-12 space-y-4">
        <p className="text-amber-300 text-sm">{rangeLabel(data.range.from,data.range.to)}</p>
        <h1 className="text-3xl md:text-5xl font-semibold leading-tight">{COLLECTIONS[kind].title}</h1>
        <p className="max-w-2xl text-zinc-300">{COLLECTIONS[kind].description} Коста-Бланка и Валенсия.</p>
      </header>
      <nav className="flex flex-wrap gap-2" aria-label="Подборки">{COLLECTION_KINDS.map(k=><Link key={k} href={collectionPath(k)} className={'px-4 py-2 rounded-full border text-sm '+(k===kind?'border-amber-400 bg-amber-400 text-zinc-950':'border-zinc-700 text-zinc-300 hover:border-amber-400')}>{COLLECTIONS[k].short}</Link>)}</nav>
      {data.error ? <p className="rounded-2xl border border-zinc-800 p-6 text-zinc-300">Не удалось загрузить подборку. Попробуйте позже.</p> : data.events.length ? <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{data.events.map(e=><EventCard key={e.id} event={e}/>)}</div> : <div className="rounded-2xl border border-zinc-800 p-8 space-y-4"><p>На этот период пока нет подтверждённых событий.</p><Link className="text-amber-300 underline" href="/events">Посмотреть всю афишу</Link></div>}
    </div><Footer/>
  </main>
}
export default function Page(props:Props){return <Suspense fallback={<p className="p-8">Загружаем подборку…</p>}><Content {...props}/></Suspense>}
