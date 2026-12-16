import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { classifyEvent, curatedTour, preparedTitle, draftPreparation, factualSummary } from '../src/lib/eventEditorial.ts'
registerHooks({resolve(specifier, context, nextResolve) {return nextResolve(specifier === './eventEditorial' && context.parentURL?.endsWith('/src/lib/eventRelevance.ts')?'./eventEditorial.ts':specifier,context)}})
const { editorialRelevance }=await import('../src/lib/eventRelevance.ts')

test('regression: observed VB Spaces classification errors and aliases',()=>{
  assert.equal(classifyEvent('Сплин','concierto. vino y tapas').category,'concerts')
  assert.equal(classifyEvent('SKRYPTONITE','theatre, bar').category,'concerts')
  assert.equal(classifyEvent('LITTLE PRINCE on the ice').category,'kids')
  assert.equal(classifyEvent('Victoria Skladchikova | alicante').category,'standup')
  assert.equal(classifyEvent('Mikhail Labkovskiy').category,'other')
  assert.equal(classifyEvent('LUDOVICO EINAUDI ESENCIAL CON BORJA NISO').category,'concerts')
  assert.equal(curatedTour('Tributo a Скриптонит'),undefined)
})
test('real Livesic examples: venue, refreshments and performer family do not override event type',()=>{
  for(const [title,desc,expected] of [
    ['Gran concierto de Año Nuevo, Fuoco European Orquesta','Concierto en Teatro Principal','concerts'],
    ['Liber-Quartet: Música americana','Dos pianos y percusión en Teatro Principal','concerts'],
    ['Orquesta Sinfónica Teatro Castelar Coral','Programa Carmina Burana','concerts'],
    ['Farrucos & Fernández, Navidad en familia','Zambomba flamenca con la familia Farruco al completo','concerts'],
    ['La corporació','Comedia en valenciano de Crit Companyia de Teatre','theatre'],
    ['La colmena','Adaptación teatral de La colmena','theatre'],
    ['El Show de Ignatius Farray','Espectáculo de humor de Ignatius Farray en el Teatro Principal','standup'],
    ['Gala sabores edición gourmet especial Navidad','Teatro de títeres y objetos con música','kids'],
    ['¡Coco el musical!','Musical familiar inspirado en una tradición','kids'],
    ['Candlelight: Disney Princesas','Concierto con música de Disney','concerts'],
    ['FESTIVAL GRUNGE IS NOT DEAD XXL','Festival de tributos al grunge','festivals'],
    ['Unknown artist','Club with wine and beer','other'],
    ['Cata de vinos','Música de fondo','food'],
  ]) assert.equal(classifyEvent(title,desc).category,expected,title)
})
test('recognized children audience in source is stronger than generic musical title',()=>{
  // A musical becomes family-oriented only when this is explicit.
  assert.equal(classifyEvent('Teatro musical familiar','Para público familiar').category,'kids')
})
test('editorial title keeps artist/tribute identity and Russian prefix without adding language claims',()=>{
  assert.equal(preparedTitle('SKRYPTONITE','concerts',true),'Концерт: Скриптонит')
  assert.equal(preparedTitle('Сплин','concerts',true),'Концерт: Сплин')
  assert.equal(preparedTitle('Концерт: Сплин','concerts',true),'Концерт: Сплин')
  assert.match(preparedTitle('LUDOVICO EINAUDI ESENCIAL CON BORJA NISO','concerts',true),/Borja Niso/)
  assert.equal(preparedTitle('Unknown Artist','other',false),'Unknown Artist')
})
const base={title:'Сплин',original_title:'Сплин',category:'food',city:'Alicante',venue_name:'VB Spaces',source_url:'https://www.vbspaces.com/es/show',ticket_url:'https://example.test/tickets',summary_ru:'«Сплин». Подробности программы уточняйте по ссылке на источник.',origin:'import',moderation_status:'draft',admin_edited:false,archived:false,event_status:'scheduled',time_unknown:true,price_min:null,is_free:null}
test('draft-only preparation corrects category, creates fact card, flags missing data',()=>{
  const p=draftPreparation(base,'Аликанте')
  assert.equal(p.patch.category,'concerts');assert.equal(p.patch.title,'Концерт: Сплин')
  assert.match(p.patch.summary_ru,/Площадка: VB Spaces/)
  assert.ok(p.issues.includes('Уточнить время'));assert.ok(p.issues.includes('Уточнить стоимость'))
  assert.equal(p.cover,'brand')
  assert.deepEqual(draftPreparation({...base,moderation_status:'approved'},'Аликанте').patch,{})
  assert.deepEqual(draftPreparation({...base,admin_edited:true},'Аликанте').patch,{})
  assert.deepEqual(draftPreparation({...base,origin:'organizer'},'Аликанте').patch,{})
  assert.deepEqual(draftPreparation({...base,event_status:'cancelled'},'Аликанте').patch,{})
  assert.deepEqual(draftPreparation({...base,...p.patch},'Аликанте').patch,{})
})
test('existing human/AI description is preserved; only category can be suggested',()=>{
  const p=draftPreparation({...base,title:'Концерт группы Сплин',summary_ru:'Проверенное описание.'},'Аликанте')
  assert.deepEqual(p.patch,{category:'concerts'})
})
test('Livesic attribution and postponement warning retained',()=>{
  assert.match(factualSummary('Концерт','Аликанте','ADDA','https://livesic.com/evento/example'),/Livesic \(livesic.com\), CC BY 4.0/)
  const p=draftPreparation({...base,event_status:'postponed'},'Аликанте')
  assert.ok(p.issues.includes('Перенос: проверить дату'))
})
test('known touring artists are ranked, not inferred-language claims; postponed gets penalty',()=>{
  const row={...base,category:'concerts',province:'Alicante',original_title:'SKRYPTONITE'}
  const known=editorialRelevance(row), unknown=editorialRelevance({...row,title:'Other artist',original_title:'Other artist'})
  assert.ok(known.score>unknown.score)
  assert.ok(!known.reasons.includes('Указан язык RU/UA'))
  assert.ok(editorialRelevance({...row,event_status:'postponed'}).score<known.score)
})
