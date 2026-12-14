import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const src=readFileSync(new URL('../src/lib/restaurantLeads.ts',import.meta.url),'utf8')
const {validateRestaurantLead,hideRestaurantContacts}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64'))
const fixture={date:'2027-01-20',guests:40,eventType:'Свадьба',name:'Тест',telegram:'https://t.me/demo_user',consent:true}
const now=new Date('2026-12-14T12:00:00Z')
test('celebration lead validation normalizes Telegram and rejects invalid input',()=>{assert.equal(validateRestaurantLead(fixture,now).telegram,'demo_user');for(const patch of [{date:'2026-01-01'},{date:'2027-02-31'},{guests:0},{eventType:'x'},{telegram:'123'},{consent:false},{website:'spam'}])assert.throws(()=>validateRestaurantLead({...fixture,...patch},now))})
test('restaurant phone and contact link are removed from public text',()=>{assert.equal(hideRestaurantContacts('Зал +34 612 345 678 https://wa.me/34612345678'),'Зал');assert.equal(hideRestaurantContacts('Пакет 65 €'),'Пакет 65 €')})
test('lead SQL is private, additive and rate-limited',()=>{const sql=readFileSync(new URL('../supabase/restaurant-pages.sql',import.meta.url),'utf8');for(const x of ['create table if not exists public.restaurant_leads','alter table public.restaurant_leads enable row level security','revoke all on public.restaurant_leads from public,anon,authenticated','restaurant_submit_lead','rate_limited'])assert.ok(sql.includes(x))})
test('preview write route is guarded',()=>{const src=readFileSync(new URL('../src/app/api/restaurant/leads/route.ts',import.meta.url),'utf8');assert.ok(src.indexOf("process.env.VERCEL_ENV==='preview'")<src.indexOf('adminDb().rpc'))})
