import { curatedTour } from './eventEditorial'
// Transparent editorial heuristic, not a popularity prediction. No paid AI calls.
export interface EditorialEvent {
  title: string
  original_title?: string | null
  source_excerpt?: string | null
  language?: string | null
  category: string
  city?: string | null
  province?: string | null
  starts_at?: string
  ends_at?: string | null
  ticket_url?: string | null
  source_name?: string | null
  source_url?: string | null
  event_status?: string
  origin?: string
}
export type Relevance = { score: number; reasons: string[] }
const fold=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
export function editorialRelevance(e: EditorialEvent): Relevance {
  const city=fold(e.city || '')
  const province=fold(e.province || '')
  const text=fold([e.original_title || e.title,e.source_excerpt].filter(Boolean).join(' '))
  const language=fold(e.language || '')
  const highCity=/^(torrevieja|alicante|alacant|alicante\/alacant|benidorm|orihuela(?: costa)?|guardamar(?: del segura)?|rojales|benijofar|pilar de la horadada|elche|elx|santa pola|altea|calp|calpe|denia|la mata|la nucia|villajoyosa|sant vicent del raspeig|san vicente del raspeig)$/.test(city)
  if (e.event_status==='cancelled' || /castellon|castello de la plana/.test(city) || (!highCity && city!=='valencia' && !['alicante','alacant','valencia'].includes(province))) return {score:0,reasons:['Вне региона или отменено']}
  let score=0
  const reasons:string[]=[]
  const add=(n:number,reason:string)=>{score+=n;reasons.push(reason)}
  if(highCity) add(30,'Коста-Бланка')
  else if(city==='valencia') add(18,'Валенсия')
  else add(12,'Целевая провинция')
  const explicitRUUA=/^(ru(?:[-_].*)?|uk(?:[-_].*)?|russian|ukrainian|русскии|украинскии|украінська|украинська|ruso|ucraniano)$/.test(language)
  if(explicitRUUA) add(24,'Указан язык RU/UA')
  else if(/\p{Script=Cyrillic}/u.test(e.original_title || e.title) || /\p{Script=Cyrillic}/u.test(e.source_excerpt || '')) add(13,'Кириллица в первоисточнике (язык проверить)')
  const weights:Record<string,number>={concerts:21,festivals:23,parties:20,theatre:15,standup:18,kids:21,quiz:23,networking:18,food:16,fairs:12,workshops:10,sport:8,free_city:10,exhibitions:4,other:5}
  add(weights[e.category] ?? 5,'Формат: '+e.category)
  if(/\b(?:tribute|tributo|candlelight|abba|queen|beatles|circo|circus|ice show|ballet|flamenco|festival|carnaval|navidad|christmas)\b|балет|цирк|трибьют|новогод|фестивал|ярмарк/.test(text)) add(14,'Массовый или языково доступный формат')
  if(curatedTour(e.original_title || e.title)?.relevant) add(22,'Гастрольное событие из редакционного списка')
  if(e.ticket_url) add(8,'Есть ссылка на билеты')
  if(e.source_url && /^(https:\/\/(?:www\.)?(?:vbspaces\.com|chaika\.org)\/)/i.test(e.source_url)) add(8,'Официальная площадка / промоутер')
  if(e.origin==='organizer') add(10,'Предложено организатором')
  if(/^(es(?:[-_].*)?|espanol|spanish|испанскии|valenciano|catalan|каталанскии)$/.test(language) && ['standup','theatre','networking','workshops','quiz'].includes(e.category)) add(-12,'Разговорный формат на испанском')
  if(e.category==='exhibitions' && e.starts_at && e.ends_at && Date.parse(e.ends_at)-Date.parse(e.starts_at)>30*86400000) add(-10,'Длительная выставка')
  if(e.event_status==='postponed') add(-35,'Дата требует подтверждения')
  return {score:Math.max(0,Math.min(100,score)),reasons}
}

