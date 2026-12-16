import type { EventCategory } from './events'

// Deterministic editorial suggestions, not language detection or popularity prediction.
// A small allowlist of tour names checked in the source calendar is intentionally exact.
export type Classification = { category: EventCategory; confidence: 'high' | 'medium' | 'low'; reason: string }
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
const key = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu,' ').trim()
type Tour = { names: string[]; title: string; category: EventCategory; prefix: string; relevant: boolean }
const TOURS: Tour[] = [
  { names:['skryptonite','скриптонит','скриптоніт','scriptonite'], title:'Скриптонит', category:'concerts', prefix:'Концерт', relevant:true },
  { names:['сплин','splean','splin'], title:'Сплин', category:'concerts', prefix:'Концерт', relevant:true },
  { names:['jah khalib','джа халиб'], title:'Jah Khalib', category:'concerts', prefix:'Концерт', relevant:true },
  { names:['victoria skladchikova','viktoria skladchikova','виктория складчикова'], title:'Виктория Складчикова', category:'standup', prefix:'Стендап', relevant:true },
  { names:['mikhail labkovskiy','mikhail labkovsky','михаил лабковский'], title:'Михаил Лабковский', category:'other', prefix:'Встреча', relevant:true },
  { names:['aphkhazeti','апхазети','афхазети'], title:'Aphkhazeti', category:'theatre', prefix:'Шоу', relevant:true },
  { names:['little prince on the ice'], title:'Маленький принц на льду', category:'kids', prefix:'Семейное шоу', relevant:true },
  { names:['ludovico einaudi esencial con borja niso'], title:'Ludovico Einaudi Esencial — Borja Niso', category:'concerts', prefix:'Концерт', relevant:true },
  { names:['echoes from the frozen north'], title:'Echoes from the Frozen North', category:'concerts', prefix:'Концерт', relevant:false },
]
export function curatedTour(title: string): Tour | undefined {
  const normalized=key(title).replace(/ (?:alicante|alacant|torrevieja|benidorm|valencia)$/,'')
  return TOURS.find(t=>t.names.some(n=>key(n)===normalized))
}

// Strong words describe the type of the EVENT, not a venue or refreshments mentioned in the copy.
// Title comes first; weak words like 'show', 'club', 'familia', 'museo' and 'beer' are not evidence alone.
type Rule = [EventCategory, RegExp, RegExp]
const RULES: Rule[] = [
 ['kids',/\b(?:infantil|kids|children|titeres|marionetas|cuentacuentos)\b|(?:детск|для детей|дитяч)|\b(?:musical|teatro|espectaculo|show) familiar\b/,/\b(?:publico familiar|para ninos|para toda la familia|musical familiar|teatro familiar|espectaculo infantil|teatro de (?:titeres|objetos|sombras)|titeres|cuentacuentos|children s show)\b|детск|для детей|дитяч/],
 ['standup',/\b(?:stand[ -]?up|monologos?|comedy|humoristas?)\b|стендап|стендапу|\b(?:show|espectaculo) de humor\b/,/\b(?:monologuista|monologos?|espectaculo de humor|show de humor|comico|comica|stand[ -]?up|comedy show)\b|стендап/],
 ['quiz',/\b(?:quiz|trivial|escape room|juegos de mesa)\b|квиз|викторин|настольн/,/\b(?:pub quiz|escape room|juegos de mesa|trivial)\b|квиз|викторин/],
 ['workshops',/\b(?:taller|workshop|masterclass|master class|curso)\b|мастер[ -]?класс|майстер[ -]?клас/,/\b(?:taller de|workshop|masterclass|master class|clase de)\b|мастер[ -]?класс|майстер[ -]?клас/],
 ['networking',/\b(?:networking|meetup|encuentro empresarial|afterwork)\b|нетворкинг|нетворкінг/,/\b(?:networking|encuentro empresarial|reunion de emprendedores)\b|нетворкинг/],
 ['festivals',/\b(?:festival|fiesta mayor|carnaval|moros y cristianos|hogueras|fallas)\b|фестивал|карнавал/,/\b(?:festival de|fiesta mayor|programa de carnaval|moros y cristianos|hogueras|fallas)\b|фестиваль/],
 ['theatre',/\b(?:ballet|musical|opera|circo|circus|magia|teatro|teatre|theatre|theater|danza|comedia)\b|балет|мюзикл|мюзикл|спектакл|вистав[аи]|цирк|опера/,/\b(?:ballet|musical|adaptacion teatral|obra teatral|obra de teatro|compania de teatre|teatro de objetos|teatro musical|comedia teatral|comedia en valenciano|espectaculo de magia|espectaculo de danza|circo|circus|opera)\b|балет|мюзикл|спектакл|вистав[аи]|цирк/],
 ['concerts',/\b(?:candlelight|concierto|concert|recital|orquest[ae]|orchestra|symphony|sinfonic[ao]|simfonic[ao]|filarmonic[ao]|quartet|quintet|guitarra clasica|tributo|m[uú]sica|music)\b|концерт|симфони|симфоніч|оркестр|трибьют|триб'ют/,/\b(?:concierto|concert|recital|orquesta|orquestra|orchestra|symphony|sinfonic[ao]|simfonic[ao]|filarmonic[ao]|cuarteto|quinteto|quartet|quintet|guitarrista|pianista|violonchelista|noche de (?:rock|punk|metal)|concierto de flamenco|villancicos|zambomba flamenca|tributo a)\b|концерт|симфони|оркестр/],
 ['parties',/\b(?:party|fiesta|nochevieja|dj|discoteca)\b|вечеринк|вечірк/,/\b(?:fiesta de|dj set|noche de fiesta|discoteca|dance party)\b|вечеринк|вечірк/],
 ['food',/\b(?:gastronom\w*|degustacion|cata de|festival gastronomico|food festival|feria de tapas|ruta de tapas|wine tasting|beer tasting)\b|гастроном|дегустац/,/\b(?:degustacion de|cata de vinos|cata de cerveza|ruta de tapas|festival gastronomico|feria gastronomica|wine tasting|beer tasting)\b|дегустац/],
 ['fairs',/\b(?:feria|mercadillo|mercado|market|rastro|expo venta)\b|ярмарк/,/\b(?:feria de|mercadillo|mercado artesanal|christmas market)\b|ярмарк/],
 ['exhibitions',/\b(?:exposicion|exhibition|muestra de arte|exposicio)\b|выставк|виставк/,/\b(?:exposicion de|exhibition of|muestra de arte|exposicion artistica)\b|выставк|виставк/],
 ['sport',/\b(?:futbol|football|baloncesto|basketball|tenis|padel|maraton|carrera deportiva|partido|liga|match|sport)\b|спорт|матч/,/\b(?:partido de|torneo de|carrera deportiva|maraton|campeonato de)\b|спорт|матч/],
]

export function classifyEvent(title: string, context?: string | null): Classification {
  const tour=curatedTour(title)
  if(tour) return {category:tour.category,confidence:'high',reason:'Уточнённый тип гастрольного события'}
  const t=fold(title), d=fold(context||'').slice(0,2000)
  // "Orquesta Teatro Castelar", "concierto ... teatro" are concerts. Theatre in a venue name is not a play.
  const explicitConcert=/\b(?:concierto|concert|recital|orquest[ae]|orchestra|quartet|candlelight|sinfonic[ao]|simfonic[ao]|filarmonic[ao])\b|концерт|оркестр/.test(t)
  const explicitStage=/\b(?:ballet|musical|opera|circo|circus)\b|балет|мюзикл|цирк|спектакл/.test(t)
  const explicitFestival=/\b(?:festival|carnaval)\b|фестивал/.test(t)
  if(explicitStage&&RULES[0][2].test(d)) return {category:'kids',confidence:'high',reason:'Сценическое мероприятие для семейной аудитории по источнику'}
  if(explicitConcert&&!explicitStage&&!explicitFestival) return {category:'concerts',confidence:'high',reason:'Музыкальный формат в названии'}
  for(const [category,titleRe] of RULES) if(titleRe.test(t)) return {category,confidence:'high',reason:'Формат в названии'}
  for(const [category,,descriptionRe] of RULES) if(descriptionRe.test(d)) return {category,confidence:'medium',reason:'Формат указан в исходных данных'}
  if(/\bmusica\b|\bmusica en vivo\b/.test(d)) return {category:'concerts',confidence:'low',reason:'Музыка упоминается в описании'}
  return {category:'other',confidence:'low',reason:'Тип события не подтверждён'}
}

const PREFIX: Record<EventCategory,string> = {concerts:'Концерт',festivals:'Фестиваль',parties:'Вечеринка',theatre:'Шоу',standup:'Стендап',kids:'Семейное мероприятие',exhibitions:'Выставка',fairs:'Ярмарка',sport:'Спортивное мероприятие',quiz:'Квиз',workshops:'Мастер-класс',food:'Гастрономическое мероприятие',networking:'Нетворкинг',free_city:'Городское мероприятие',other:''}
const placeholder='Подробности программы уточняйте по ссылке на источник.'
export const LIVESIC_CREDIT='Данные: Livesic (livesic.com), CC BY 4.0.'
export function isLivesic(sourceUrl?:string|null, sourceName?:string|null) {
  if(sourceUrl) {try {if(new URL(sourceUrl).hostname.replace(/^www\./,'')==='livesic.com')return true} catch {/* invalid URL */}}
  return /\blivesic\b/i.test(sourceName||'')
}
export function isVbSpaces(sourceUrl?:string|null) {
  try {return new URL(sourceUrl||'').hostname.replace(/^www\./,'')==='vbspaces.com'} catch {return false}
}
export function preparedTitle(original: string, category: EventCategory, known: boolean) {
  const tour=curatedTour(original)
  if(tour && tour.category===category)return `${tour.prefix}: ${tour.title}`
  const prefix=PREFIX[category]
  if(!known || !prefix || /^\s*(концерт|фестиваль|вечеринка|стендап|шоу|спектакль|детское мероприятие|семейное мероприятие|выставка|ярмарка|мастер[ -]?класс|квиз|нетворкинг|вистава|концерт|фестиваль|вечірка)(?:\s|[:—–-]|$)/iu.test(original))return original.slice(0,200)
  return `${prefix}: ${original}`.slice(0,200)
}
export function factualSummary(title:string,cityRu:string|null,venue:string|null,sourceUrl?:string|null,sourceName?:string|null) {
  // Facts only; no invented program, audience, language, ticket availability or copied description.
  return `${title}.${cityRu ? ` Город: ${cityRu}.` : ''}${venue ? ` Площадка: ${venue}.` : ''} ${placeholder}${isLivesic(sourceUrl,sourceName)?` ${LIVESIC_CREDIT}`:''}`.slice(0,1000)
}
export type PrepInput = { title:string; original_title?:string|null; source_excerpt?:string|null; summary_ru?:string|null; category:string; city?:string|null; venue_name?:string|null; source_url?:string|null; source_name?:string|null; ticket_url?:string|null; image_url?:string|null; time_unknown?:boolean; price_min?:number|string|null; price_text?:string|null; is_free?:boolean|null; event_status?:string; origin?:string; moderation_status?:string; admin_edited?:boolean; archived?:boolean }
export type PrepPatch = { category?:EventCategory; title?:string; original_title?:string; summary_ru?:string }
export type Preparation = { patch:PrepPatch; issues:string[]; classification:Classification; cover:'image'|'brand' }
export function draftPreparation(row:PrepInput, cityLabel:string|null):Preparation {
  const original=row.original_title||row.title
  const classification=classifyEvent(original,row.source_excerpt)
  const issues:string[]=[]
  if(row.event_status==='postponed')issues.push('Перенос: проверить дату')
  if(row.time_unknown)issues.push('Уточнить время')
  if(row.is_free!==true && row.price_min==null && !row.price_text)issues.push('Уточнить стоимость')
  if(!row.ticket_url)issues.push('Нет ссылки на билеты')
  if(!row.venue_name)issues.push('Уточнить площадку')
  if(classification.confidence==='low' && row.category==='other')issues.push('Уточнить тип события')
  const patch:PrepPatch={}
  if(row.origin==='import'&&row.moderation_status==='draft'&&!row.admin_edited&&!row.archived&&row.event_status!=='cancelled'){
    const confident=classification.confidence!=='low'
    // Existing working classifications from structured providers must not be overwritten merely by weak keywords.
    if(confident&&classification.category!==row.category&&(classification.confidence==='high'||row.category==='other'||['food','theatre','kids','standup'].includes(row.category)))patch.category=classification.category
    const category=(patch.category||row.category) as EventCategory
    const isTemplate=!row.summary_ru||row.summary_ru.includes(placeholder)
    if(isTemplate){
      const title=preparedTitle(original,category,confident&&classification.category===category)
      if(title!==row.title){patch.title=title;if(!row.original_title)patch.original_title=original}
      const summary=factualSummary(title,cityLabel,row.venue_name||null,row.source_url,row.source_name)
      if(summary!==row.summary_ru)patch.summary_ru=summary
    }
  }
  return {patch,issues,classification,cover:row.image_url?'image':'brand'}
}
