import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense,cache } from 'react'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { loadPublicRestaurant } from '@/lib/server/restaurants'
import { SITE_URL,truncate } from '@/lib/site'
import { eventPath } from '@/lib/events'
import { isRestaurantPreview,demoPublicRestaurant } from '@/lib/server/restaurantPreview'
import { hideRestaurantContacts } from '@/lib/restaurantLeads'
import RestaurantLeadForm from '@/components/restaurant/RestaurantLeadForm'
const getRestaurant=cache(async (slug:string)=>isRestaurantPreview(slug)?demoPublicRestaurant():loadPublicRestaurant(slug))
type Props={params:Promise<{slug:string}>}
export async function generateMetadata({params}:Props):Promise<Metadata>{
  const {slug}=await params
  const r=await getRestaurant(slug)
  if(isRestaurantPreview(slug))return {title:'Демо-ресторан Mar de Sol',robots:{index:false,follow:false}}
  if(!r)return {title:'Ресторан не найден',robots:{index:false,follow:false}}
  return {title:hideRestaurantContacts(r.name)+' — ресторан в '+r.city+' | AZUKITA PRO',description:truncate(hideRestaurantContacts(r.description||r.name+' · '+r.cuisine+' · '+r.city)),alternates:{canonical:SITE_URL+'/restaurant/'+slug},openGraph:{title:hideRestaurantContacts(r.name),description:truncate(hideRestaurantContacts(r.description)),images:r.cover_url?[r.cover_url]:[]}}
}
export default function Page({params}:Props){return <Suspense fallback={<main className="p-8">Загрузка ресторана…</main>}><RestaurantPage params={params}/></Suspense>}
async function RestaurantPage({params}:Props){
  await connection()
  const {slug}=await params
  const r=await getRestaurant(slug)
  if(!r)notFound()
  const demo=isRestaurantPreview(slug)
  const name=hideRestaurantContacts(r.name),description=hideRestaurantContacts(r.description),cuisine=hideRestaurantContacts(r.cuisine),address=hideRestaurantContacts(r.address)
  const map='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(r.lat!=null&&r.lng!=null?r.lat+','+r.lng:address+', '+r.city)
  const schema={'@context':'https://schema.org','@type':'Restaurant',name,url:SITE_URL+'/restaurant/'+slug,description,image:[r.cover_url,...r.photos].filter(Boolean),servesCuisine:cuisine,address:{'@type':'PostalAddress',streetAddress:address,addressLocality:r.city,addressRegion:r.province,addressCountry:'ES'},...(r.lat!=null?{geo:{'@type':'GeoCoordinates',latitude:r.lat,longitude:r.lng}}:{}),...(r.rating?{aggregateRating:{'@type':'AggregateRating',ratingValue:r.rating.value,reviewCount:r.rating.count}}:{})}
  return <main className="bg-white text-zinc-900 pb-28">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/>
    <header className="relative min-h-[100svh] flex items-end bg-zinc-900 text-white overflow-hidden">
      {r.cover_url&&<img src={r.cover_url} alt={name} fetchPriority="high" className="absolute inset-0 w-full h-full object-cover"/>}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent"/>
      <div className="relative max-w-4xl mx-auto w-full p-7 sm:p-14"><Link href="/" className="text-sm tracking-widest">AZUKITA PRO</Link><h1 className="text-5xl sm:text-7xl font-semibold mt-5">{name}</h1><p className="mt-4 text-xl">{[cuisine,r.city].filter(Boolean).join(' · ')}</p>{r.rating&&<p className="mt-3 text-amber-300">★ {r.rating.value} ({r.rating.count})</p>}</div>
    </header>
    <div className="max-w-4xl mx-auto px-5 space-y-12 py-10">{demo&&<p className="rounded-xl bg-amber-100 px-4 py-3 text-amber-900">Демонстрационная страница · вымышленные данные. <Link href="/restaurant-preview/cabinet" className="underline">Кабинет</Link> · <Link href="/venue-tenders?demo=1" className="underline">Пример тендера</Link></p>}
      <section><h2 className="text-3xl font-semibold mb-4">О ресторане</h2><p className="whitespace-pre-line leading-relaxed">{description}</p>{r.photos.length>0&&<div className="flex overflow-x-auto snap-x snap-mandatory gap-3 mt-5">{r.photos.map((url,i)=><img key={i} src={url} alt={name+' — фото '+(i+1)} loading="lazy" className="snap-center shrink-0 w-[85%] aspect-[4/3] rounded-2xl object-cover"/>)}</div>}</section>
      {r.events.length>0&&<section><h2 className="text-3xl font-semibold mb-4">Ближайшие события</h2><div className="grid gap-3 sm:grid-cols-2">{r.events.map(e=><Link className="rounded-2xl border overflow-hidden" href={demo?'#celebration':eventPath(e.slug)} key={e.id}>{e.image_url&&<img src={e.image_url} alt="" loading="lazy" className="w-full aspect-video object-cover"/>}<div className="p-4"><p>{new Date(e.starts_at).toLocaleDateString('ru-RU',{timeZone:'Europe/Madrid'})}</p><h3 className="font-semibold text-lg">{hideRestaurantContacts(e.title)}</h3></div></Link>)}</div></section>}
      {r.packages.length>0&&<section><h2 className="text-3xl font-semibold mb-4">Пакеты праздника</h2><div className="grid gap-3 sm:grid-cols-3">{r.packages.map((p,i)=><article key={i} className="border rounded-2xl p-5"><h3 className="font-semibold text-xl">{hideRestaurantContacts(p.name)}</h3><p className="text-2xl mt-3">{p.price_per_person} € <span className="text-sm">/ гость</span></p><p>От {p.min_guests} гостей</p><p className="whitespace-pre-line mt-4">{hideRestaurantContacts(p.includes)}</p></article>)}</div></section>}
      <section id="celebration"><h2 className="text-3xl font-semibold mb-4">Праздники у нас</h2><div className="grid grid-cols-3 gap-3 text-center">{[['Зал',r.capacity_hall],['Терраса',r.capacity_terrace],['Всего',r.capacity_total]].map(([label,n])=><div key={label} className="bg-zinc-100 p-3 rounded-xl"><strong className="text-2xl block">{n}</strong>{label}</div>)}</div><RestaurantLeadForm slug={slug} name={name} capacity={r.capacity_total} packages={r.packages.map(p=>({position:p.position,name:hideRestaurantContacts(p.name),min_guests:p.min_guests,price_per_person:p.price_per_person}))} demo={demo}/></section>
      {r.specialists.length>0&&<section><h2 className="text-3xl font-semibold mb-4">Специалисты, которых рекомендует ресторан</h2><div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{r.specialists.map(s=><Link href={demo?'#celebration':'/specialist/'+s.id} key={s.id} className="border rounded-xl p-3">{s.avatar_url&&<img src={s.avatar_url} alt="" loading="lazy" className="aspect-square object-cover rounded-lg w-full"/>}<strong>{s.full_name}</strong><p>{s.category}</p></Link>)}</div></section>}
      {r.reviews?.length>0&&<section><h2 className="text-3xl font-semibold mb-4">Отзывы</h2>{r.reviews.map((v:{rating:number;comment:string|null;created_at:string},i:number)=><article key={i} className="border rounded-xl p-4 mb-3"><p className="text-amber-600">{"★".repeat(v.rating)}</p><p>{hideRestaurantContacts(v.comment)}</p></article>)}</section>}
      <section id="contacts"><h2 className="text-3xl font-semibold mb-4">Адрес и карта</h2><p>{address}, {r.city}</p><a className="underline inline-block my-3" href={map} target="_blank" rel="noopener noreferrer">Открыть на карте</a>{!demo&&<iframe title="Карта ресторана" loading="lazy" className="w-full h-64 rounded-2xl border" referrerPolicy="no-referrer" src={"https://maps.google.com/maps?output=embed&q="+encodeURIComponent(r.lat!=null&&r.lng!=null?r.lat+","+r.lng:address+", "+r.city)}/>}</section>
    {demo&&<p id="demo-subscription" className="rounded-xl bg-amber-100 p-4 text-amber-900">Пример комплимента: бокал фирменного лимонада. В демо подписка не создаётся.</p>}</div>
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t p-3 flex justify-center gap-2 pb-[max(12px,env(safe-area-inset-bottom))]"><a className="bg-amber-400 text-black rounded-full px-4 py-3 text-sm font-semibold text-center" href={demo?'#demo-subscription':'/api/restaurant/subscribe?slug='+slug}>Подписаться и получить комплимент</a><RestaurantLeadForm slug={slug} name={name} capacity={r.capacity_total} packages={r.packages.map(p=>({position:p.position,name:hideRestaurantContacts(p.name),min_guests:p.min_guests,price_per_person:p.price_per_person}))} demo={demo} compact/></nav>
  </main>
}
