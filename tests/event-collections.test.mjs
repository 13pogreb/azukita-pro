import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
registerHooks({resolve(specifier,context,next){if(['./eventRelevance','./eventEditorial'].includes(specifier))return next(specifier+'.ts',context);return next(specifier,context)}})
const {collectionRange, selectCollection, scheduledCollection, explicitlyRuUa, madridDate}=await import('../src/lib/eventCollections.ts')
const now=new Date('2026-12-17T09:00:00Z')
const event=(id,extra={})=>({id,title:'Событие '+id,original_title:null,category:'concerts',city:'Alicante',province:'Alicante',starts_at:'2026-12-19T18:00:00Z',time_unknown:false,language:null,is_free:false,archived:false,event_status:'scheduled',moderation_status:'approved',...extra})
const range=k=>collectionRange(k,madridDate(now))
test('Friday–Sunday Madrid, including current Sunday',()=>{
 assert.deepEqual(range('weekend'),{anchor:'2026-12-17',from:'2026-12-18',to:'2026-12-20',period:'2026-12-14'})
 assert.equal(collectionRange('weekend','2026-12-20').from,'2026-12-18')
 assert.equal(collectionRange('weekend','2026-12-21').from,'2026-12-25')
 assert.equal(madridDate('2026-12-31T23:30:00Z'),'2027-01-01')
})
test('date anchors preserve a posted period; malformed date is rejected',()=>{
 assert.equal(collectionRange('weekend','2026-12-21','2026-12-17').to,'2026-12-20')
 assert.equal(collectionRange('weekend','2026-12-21','2026-11-31').anchor,'2026-12-21')
})
test('drafts, past events, cancelled and postponed events are never selected',()=>{
 let input=[event('1'),event('2',{moderation_status:'draft'}),event('3',{event_status:'cancelled'}),event('4',{event_status:'postponed'}),event('5',{archived:true}),event('6',{starts_at:'2026-12-16T18:00:00Z'}),event('7',{starts_at:'2026-12-21T18:00:00Z'})]
 assert.deepEqual(selectCollection('weekend',input,range('weekend'),now).map(e=>e.id),['1'])
})
test('only confirmed free and kids; zero price alone is not evidence',()=>{
 const rows=[event('1',{is_free:true}),event('2',{price_min:0,is_free:null}),event('3',{category:'kids'}),event('4',{category:'concerts',title:'Семья'})]
 assert.deepEqual(selectCollection('free',rows,range('free'),now).map(e=>e.id),['1'])
 assert.deepEqual(selectCollection('family',rows,range('family'),now).map(e=>e.id),['3'])
})
test('explicit multilingual RU/UA, no artist nationality or title guessing',()=>{
 for(const lang of ['ru','uk-UA','Русский','Русский и испанский','Українська','українською','russian','ruso'])assert.ok(explicitlyRuUa(lang),lang)
 for(const lang of ['','es','English','Turkish','unknown'])assert.equal(explicitlyRuUa(lang),false,lang)
 assert.deepEqual(selectCollection('language',[event('1',{title:'Скриптонит'}),event('2',{language:'Русский и испанский'})],range('language'),now).map(e=>e.id),['2'])
})
test('duplicate performances are collapsed; diversity before filling',()=>{
 const rows=[event('1',{title:'Повтор шоу'}),event('2',{title:'Повтор шоу'}),event('3'),event('4'),event('5',{city:'Torrevieja'}),event('6',{city:'Valencia',province:'Valencia'})]
 const out=selectCollection('weekend',rows,range('weekend'),now,4)
 assert.equal(out.length,4)
 assert.equal(out.filter(e=>e.title==='Повтор шоу').length,1)
 assert.equal(new Set(out.map(e=>e.city)).size,3)
})
test('one rubrica per scheduled weekday',()=>{
 assert.equal(scheduledCollection('2026-12-14'),'language')
 assert.equal(scheduledCollection('2026-12-15'),'family')
 assert.equal(scheduledCollection('2026-12-16'),'free')
 assert.equal(scheduledCollection('2026-12-17'),'weekend')
 assert.equal(scheduledCollection('2026-12-18'),undefined)
})
