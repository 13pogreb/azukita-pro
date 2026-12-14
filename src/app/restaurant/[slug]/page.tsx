import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense,cache } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { loadPublicRestaurant } from '@/lib/server/restaurants'
import { SITE_URL,truncate } from '@/lib/site'
import { eventPath } from '@/lib/events'
import { validHttps,type RestaurantLink } from '@/lib/restaurants'
const getRestaurant=cache(loadPublicRestaurant)
type Props={params:Promise<{slug:string}>}
export async function generateMetadata({params}:Props):Promise<Metadata>{
  const {slug}=await params
  const r=await getRestaurant(slug)
  if(!r)return {title:'Ресторан не найден',robots:{index:false,follow:false}}
  return {title:r.name+' — ресторан в '+r.city+' | AZUKITA PRO',description:truncate(r.description||r.name+' · '+r.cuisine+' · '+r.city),alternates:{canonical:SITE_URL+'/restaurant/'+slug},openGraph:{title:r.name,description:truncate(r.description),images:r.cover_url?[r.cover_url]:[]}}
}
export default function Page({params}:Props){return <Suspense fallback={<main className="p-8">Загрузка ресторана…</main>}><RestaurantPage params={params}/></Suspense>}
async function RestaurantPage({params}:Props){
  await connection()
  const {slug}=await params
  const r=await getRestaurant(slug)
  if(!r)notFound()
  const links=(Array.isArray(r.links)?r.links:[]) as RestaurantLink[]
  const map='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(r.lat!=null&&r.lng!=null?r.lat+','+r.lng:r.address+', '+r.city)
  const schema={'@context':'https://schema.org','@type':'Restaurant',name:r.name,url:SITE_URL+'/restaurant/'+slug,description:r.description,image:[r.cover_url,...r.photos].filter(Boolean),servesCuisine:r.cuisine,address:{'@type':'PostalAddress',streetAddress:r.address,addressLocality:r.city,addressRegion:r.province,addressCountry:'ES'},...(r.lat!=null?{geo:{'@type':'GeoCoordinates',latitude:r.lat,longitude:r.lng}}:{}),...(r.rating?{aggregateRating:{'@type':'AggregateRating',ratingValue:r.rating.value,reviewCount:r.rating.count}}:{})}
  return <main className="bg-white text-zinc-900 pb-28">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/>
    <header className="relative min-h-[85svh] flex items-end bg-zinc-900 text-white overflow-hidden">
      {r.cover_url&&<img src={r.cover_url} alt={r.name} fetchPriority="high" className="absolute inset-0 w-full h-full object-cover"/>}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent"/>
      <div className="relative max-w-4xl mx-auto w-full p-7 sm:p-14"><Link href="/" className="text-sm tracking-widest">AZUKITA PRO</Link><h1 className="text-5xl sm:text-7xl font-semibold mt-5">{r.name}</h1><p className="mt-4 text-xl">{[r.cuisine,r.city].filter(Boolean).join(' · ')}</p>{r.rating&&<p className="mt-3 text-amber-300">★ {r.rating.value} ({r.rating.count})</p>}</div>
    </header>
    <div className="max-w-4xl mx-auto px-5 space-y-12 py-10">
      <section><h2 className="text-3xl font-semibold mb-4">О ресторане</h2><p className="whitespace-pre-line leading-relaxed">{r.description}</p>{r.photos.length>0&&<div className="flex overflow-x-auto snap-x snap-mandatory gap-3 mt-5">{r.photos.map((url,i)=><img key={i} src={url} alt={r.name+' — фото '+(i+1)} loading="lazy" className="snap-center shrink-0 w-[85%] aspect-[4/3] rounded-2xl object-cover"/>)}</div>}</section>
      {r.events.length>0&&<section><h2 className="text-3xl font-semibold mb-4">Ближайшие события</h2><div className="grid gap-3 sm:grid-cols-2">{r.events.map(e=><Link className="rounded-2xl border overflow-hidden" href={eventPath(e.slug)} key={e.id}>{e.image_url&&<img src={e.image_url} alt="" loading="lazy" className="w-full aspect-video object-cover"/>}<div className="p-4"><p>{new Date(e.starts_at).toLocaleDateString('ru-RU',{timeZone:'Europe/Madrid'})}</p><h3 className="font-semibold text-lg">{e.title}</h3></div></Link>)}</div></section>}
      {r.packages.length>0&&<section><h2 className="text-3xl font-semibold mb-4">Пакеты праздника</h2><div className="grid gap-3 sm:grid-cols-3">{r.packages.map((p,i)=><article key={i} className="border rounded-2xl p-5"><h3 className="font-semibold text-xl">{p.name}</h3><p className="text-2xl mt-3">{p.price_per_person} € <span className="text-sm">/ гость</span></p><p>От {p.min_guests} гостей</p><p className="whitespace-pre-line mt-4">{p.includes}</p></article>)}</div></section>}
      <section id="celebration"><h2 className="text-3xl font-semibold mb-4">Праздники у нас</h2><div className="grid grid-cols-3 gap-3 text-center">{[['Зал',r.capacity_hall],['Терраса',r.capacity_terrace],['Всего',r.capacity_total]].map(([label,n])=><div key={label} className="bg-zinc-100 p-3 rounded-xl"><strong className="text-2xl block">{n}</strong>{label}</div>)}</div><a href="#contacts" className="mt-5 inline-block rounded-full bg-zinc-900 text-white px-6 py-3">Узнать о празднике</a></section>
      {r.specialists.length>0&&<section><h2 className="text-3xl font-semibold mb-4">Специалисты, которых рекомендует ресторан</h2><div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{r.specialists.map(s=><Link href={'/specialist/'+s.id} key={s.id} className="border rounded-xl p-3">{s.avatar_url&&<img src={s.avatar_url} alt="" loading="lazy" className="aspect-square object-cover rounded-lg w-full"/>}<strong>{s.full_name}</strong><p>{s.category}</p></Link>)}</div></section>}
      <section id="contacts"><h2 className="text-3xl font-semibold mb-4">Адрес и часы работы</h2><p>{r.address}, {r.city}</p><a className="underline inline-block my-3" href={map} target="_blank" rel="noopener noreferrer">Открыть на карте</a><p className="whitespace-pre-line">{r.opening_hours}</p><div className="flex flex-wrap gap-3 mt-4">{links.filter(l=>validHttps(l.url)).map((l,i)=><a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="border rounded-full px-4 py-2">{l.label}</a>)}</div></section>
    </div>
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t p-3 flex justify-center gap-2 pb-[max(12px,env(safe-area-inset-bottom))]"><a className="bg-amber-400 text-black rounded-full px-4 py-3 text-sm font-semibold text-center" href={'/api/restaurant/subscribe?slug='+slug}>Подписаться и получить комплимент</a><a href="#celebration" className="bg-zinc-900 text-white rounded-full px-4 py-3 text-sm">Праздник</a></nav>
  </main>
}
