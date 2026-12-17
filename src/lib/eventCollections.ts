import { editorialRelevance } from './eventRelevance'
import type { PublicEvent } from './events'

export const COLLECTIONS = {
  weekend: { title: 'Куда сходить на выходных', short: 'На выходных', description: 'Концерты, шоу и другие интересные планы на пятницу, субботу и воскресенье.', weekday: 4, days: 3 },
  family: { title: 'Куда сходить с детьми', short: 'С детьми', description: 'Детские и семейные мероприятия на ближайшие две недели.', weekday: 2, days: 14 },
  free: { title: 'Бесплатные мероприятия', short: 'Бесплатно', description: 'События с подтверждённым бесплатным входом на ближайшие две недели.', weekday: 3, days: 14 },
  language: { title: 'События на русском и украинском', short: 'На русском и украинском', description: 'Мероприятия с указанным русским или украинским языком на ближайшие три месяца.', weekday: 1, days: 90 },
} as const
export type CollectionKind = keyof typeof COLLECTIONS
export const COLLECTION_KINDS = Object.keys(COLLECTIONS) as CollectionKind[]
export const isCollectionKind = (s: string): s is CollectionKind => Object.prototype.hasOwnProperty.call(COLLECTIONS, s)
export const SOCIAL_ITEMS = 4
export const MIN_SOCIAL_ITEMS = 2
const DAY = 86400_000
export function madridDate(date: Date | string) {
  return new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(date))
}
export function shift(date: string, days: number) {
  return new Date(Date.parse(date+'T12:00:00Z') + days*DAY).toISOString().slice(0,10)
}
export function weekday(date: string) { return new Date(date+'T12:00:00Z').getUTCDay() }
export function monday(date: string) { return shift(date, -((weekday(date)+6)%7)) }
function validDate(date: string) { return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date+'T12:00:00Z')) && shift(date,0)===date }
export function collectionRange(kind: CollectionKind, today: string, anchor?: string) {
  // Date anchors keep a social link attached to its original period. Bound older/future requests.
  const day = anchor && validDate(anchor) && anchor>=shift(today,-90) && anchor<=shift(today,7) ? anchor : today
  const dow=weekday(day)
  const from=kind==='weekend' ? shift(day,dow===0?-2:5-dow) : day
  return {anchor:day, from, to:shift(from,COLLECTIONS[kind].days-1), period:monday(day)}
}
export function dateLabel(date:string){ return new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'}).format(new Date(date+'T12:00:00Z')) }
export function rangeLabel(from:string,to:string){return from===to?dateLabel(from):dateLabel(from)+' — '+dateLabel(to)}
export function explicitlyRuUa(language?:string|null) {
  // Use only supplied language, never Cyrillic names or artist nationality.
  const value=(language||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  return /(?:^|[^\p{L}])(?:ru|uk|russian|ukrainian|ruso|ucraniano|русски[ий]|русском|русский|украински[ий]|украинском|украінськ[аои]|украинська|російською|росииською|украінською|українською)(?=$|[^\p{L}])/u.test(value)
}
type Candidate = PublicEvent & { moderation_status: string }
const titleKey=(e:Candidate)=>(e.original_title||e.title).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export function selectCollection(kind:CollectionKind,rows:Candidate[],range:ReturnType<typeof collectionRange>,now:Date,max=12) {
  const today=madridDate(now)
  const filtered=rows.filter(e=>{
    const time=Date.parse(e.starts_at)
    if(e.moderation_status!=='approved'||e.archived||!['scheduled','rescheduled'].includes(e.event_status)||!e.city||!Number.isFinite(time))return false
    const date=madridDate(e.starts_at)
    if(date<range.from||date>range.to||date<today||(!e.time_unknown&&time<=now.getTime()))return false
    if(kind==='family')return e.category==='kids'
    if(kind==='free')return e.is_free===true
    if(kind==='language')return explicitlyRuUa(e.language)
    return true
  }).map(e=>({e,score:editorialRelevance(e).score})).filter(x=>x.score>0)
    .sort((a,b)=>b.score-a.score||a.e.starts_at.localeCompare(b.e.starts_at)||a.e.id.localeCompare(b.e.id))
  // Diversity: same touring/recurring show only once per collection; at most 2 per city in the first pass.
  const result:PublicEvent[]=[], seen=new Set<string>(), cities=new Map<string,number>()
  for(const diverse of [true,false]){
    for(const {e} of filtered){
      const key=titleKey(e)
      if(!key||seen.has(key)||(diverse&&(cities.get(e.city!)||0)>=2))continue
      result.push(e);seen.add(key);cities.set(e.city!, (cities.get(e.city!)||0)+1)
      if(result.length>=max)return result
    }
  }
  return result
}
export function scheduledCollection(today:string){return COLLECTION_KINDS.find(kind=>COLLECTIONS[kind].weekday===weekday(today))}
