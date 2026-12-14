import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const source=readFileSync(new URL('../src/lib/telegramTenderFlow.ts',import.meta.url),'utf8')
const {categoriesFromProfiles,canCreateTender,parseTenderDate,parseTenderBudget,cityMatches,tenderNotification,tenderDigestNotification}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'))
test('only clients and restaurants can initiate tender flow',()=>{
  for(const role of ['client','restaurant']) assert.equal(canCreateTender(role),true)
  for(const role of ['specialist','admin','marketer']) assert.equal(canCreateTender(role),false)
})
test('actual profile categories, trimmed, deduplicated and separate',()=>{
  assert.deepEqual(new Set(categoriesFromProfiles([{category:' DJ, Фотограф '},{category:'DJ'},{category:null}])),new Set(['DJ','Фотограф']))
})
test('date and budget validation',()=>{
  assert.equal(parseTenderDate('29.02.2027','2026-12-14'),null)
  assert.equal(parseTenderDate('13.12.2026','2026-12-14'),null)
  assert.equal(parseTenderDate('15.12.2028','2026-12-14'),null)
  assert.equal(parseTenderDate('29.02.2028','2026-12-14'),'2028-02-29')
  for(const value of ['99','-100','1e3','1000001','100.123']) assert.equal(parseTenderBudget(value),null)
  assert.equal(parseTenderBudget('125,50'),125.5)
})
test('exact city match, explicit work cities over legacy location',()=>{
  assert.equal(cityMatches(' Alicante ',['alicante','Elche'],null),true)
  assert.equal(cityMatches('Alicante',['Torrevieja'],'Alicante'),false)
  assert.equal(cityMatches('Torrevieja',[],'torrevieja'),true)
  assert.equal(cityMatches('Alicante',[],'Alicante provincia'),false)
})
test('button opens tender, never reveals specialist identity',()=>{
  const tender={category:'DJ',location:'Alicante',event_date:'2027-01-02',budget:500,specialist_id:'private-profile-id'}
  const n=tenderNotification('new_tender',tender,'https://azukita.pro','t1')
  assert.equal(n.reply_markup.inline_keyboard[0][0].text,'Откликнуться')
  const b=tenderNotification('new_bid',tender,'https://azukita.pro','t1')
  assert.equal(b.reply_markup.inline_keyboard[0][0].text,'Открыть тендер')
  assert.equal(b.reply_markup.inline_keyboard[0][0].url,'https://azukita.pro/tenders/t1')
  assert.equal(JSON.stringify(b).includes('private-profile-id'),false)
})
test('migration has RLS, service-only publishing, atomic batch and insert-only bid event',()=>{
  const sql=readFileSync(new URL('../supabase/telegram-tenders.sql',import.meta.url),'utf8')
  assert.match(sql,/telegram_tender_drafts enable row level security/)
  assert.match(sql,/telegram_tender_deliveries enable row level security/)
  assert.match(sql,/grant execute on function public\.telegram_tender_publish[^;]+to service_role/)
  assert.match(sql,/foreach cat in array cats loop/)
  assert.match(sql,/after insert on public\.quick_tender_bids/)
  assert.match(sql,/for update skip locked/)
})

test('digest aggregates without identity disclosure and handles Russian plural',()=>{
  const tender={category:'DJ',location:'Alicante',event_date:'2027-01-02',budget:500,specialist_id:'secret'}
  for(const [count,word] of [[1,'отклик'],[2,'отклика'],[11,'откликов'],[17,'откликов']]){
    const message=tenderDigestNotification(count,tender,'https://azukita.pro','t1')
    assert.ok(message.text.includes('ещё '+count+' '+word+'!'))
    assert.equal(message.reply_markup.inline_keyboard[0][0].url,'https://azukita.pro/tenders/t1')
    assert.equal(JSON.stringify(message).includes('secret'),false)
  }
})
test('SQL separates first three bids from pending hourly digests and acknowledges an exact claimed batch',()=>{
  const sql=readFileSync(new URL('../supabase/telegram-tenders.sql',import.meta.url),'utf8')
  assert.match(sql,/bid_count=s\.bid_count\+1/)
  assert.match(sql,/new\.id,n>3/)
  assert.match(sql,/where not digest and sent_at is null/)
  assert.match(sql,/next_digest_at=now\(\)\+interval '1 hour'/)
  assert.match(sql,/lease_until=now\(\)\+interval '1 hour'/)
  assert.match(sql,/event_key=any\(keys\)/)
  assert.match(sql,/sent_at=case when p_sent then now\(\) else sent_at end/)
  assert.equal((sql.match(/\$\$/g)||[]).length%2,0)
})
