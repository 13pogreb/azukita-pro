import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { COLLECTIONS, collectionRange, madridDate, selectCollection, SOCIAL_ITEMS, rangeLabel, type CollectionKind } from '@/lib/eventCollections'
import { PUBLIC_EVENT_COLUMNS, PUBLIC_EVENT_COLUMNS_BASE, REGION_OR_FILTER, zonedToUtcIso, addDays, cityRu, formatEventWhen, formatEventPrice, eventPath, type PublicEvent } from '@/lib/events'
import { SITE_URL, truncate } from '@/lib/site'

export async function getCollection(kind:CollectionKind, anchor?:string, now=new Date()) {
  const today=madridDate(now), range=collectionRange(kind,today,anchor)
  const empty={kind,range,events:[] as PublicEvent[],error:false}
  if(range.to<today)return empty
  if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)return {...empty,error:true}
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
  const from=zonedToUtcIso(range.from<today?today:range.from,'00:00')!
  const to=zonedToUtcIso(addDays(range.to,1),'00:00')!
  const query=(columns:string)=>{
    let q=db.from('events').select(columns+', moderation_status').eq('moderation_status','approved').eq('archived',false)
      .in('event_status',['scheduled','rescheduled']).or(REGION_OR_FILTER).gte('starts_at',from).lt('starts_at',to)
    if(kind==='family')q=q.eq('category','kids')
    if(kind==='free')q=q.eq('is_free',true)
    if(kind==='language')q=q.not('language','is',null)
    return q.order('starts_at').order('id').limit(1000)
  }
  try{
    let {data,error}=await query(PUBLIC_EVENT_COLUMNS)
    if(error)({data,error}=await query(PUBLIC_EVENT_COLUMNS_BASE))
    if(error)return {...empty,error:true}
    return {...empty,events:selectCollection(kind,(data||[]) as unknown as (PublicEvent & {moderation_status:string})[],range,now)}
  }catch{return {...empty,error:true}}
}
export type CollectionResult=Awaited<ReturnType<typeof getCollection>>
export function collectionPath(kind:CollectionKind,anchor?:string){return '/events/collections/'+kind+(anchor?'?date='+encodeURIComponent(anchor):'')}
export function collectionUrl(c:CollectionResult,network:'telegram'|'instagram'){
  const u=new URL(collectionPath(c.kind,c.range.anchor),SITE_URL)
  u.searchParams.set('utm_source',network);u.searchParams.set('utm_medium','social');u.searchParams.set('utm_campaign','event_collections')
  u.searchParams.set('utm_content',c.kind);return u.toString()
}
export function collectionImagePath(c:CollectionResult){return '/events/collections/'+c.kind+'/image?date='+encodeURIComponent(c.range.anchor)}
function eventLink(e:PublicEvent){const u=new URL(eventPath(e.slug),SITE_URL);u.searchParams.set('utm_source','telegram');u.searchParams.set('utm_medium','social');u.searchParams.set('utm_campaign','event_collections');return u.toString()}
export function collectionPost(c:CollectionResult,network:'telegram'|'instagram'){
  const head=COLLECTIONS[c.kind].title+' • '+rangeLabel(c.range.from,c.range.to)+'\nКоста-Бланка и Валенсия'
  const items=c.events.slice(0,SOCIAL_ITEMS).map(e=>[truncate(e.title,150),[cityRu(e.city),formatEventWhen(e)+(e.time_unknown?' (время уточняется)':''),truncate(formatEventPrice(e),80)].filter(Boolean).join(' · '),network==='telegram'?eventLink(e):''].filter(Boolean).join('\n'))
  const tail=network==='telegram'?'Все события и подробности: '+collectionUrl(c,network):'Подробности и актуальные даты: azukita.pro → Афиша → Подборки. Сохрани, чтобы не потерять!'
  const credit=c.events.slice(0,SOCIAL_ITEMS).some(e=>/livesic/i.test(e.source_name||'')||/https:\/\/(?:www\.)?livesic\.com\//i.test(e.source_url||''))?'Источники отдельных событий: Livesic, CC BY 4.0.':''
  return [head,...items,tail,credit,'#ДавайСходим #КостаБланка #АфишаИспании'].filter(Boolean).join('\n\n')
}
