import { adminDb,userDb,telegramApi } from '@/lib/server/telegram'
import { contactVisible } from '@/lib/restaurantBookings'
import { campaignTextValid } from '@/lib/restaurants'
import { madridToday,hideRestaurantContacts } from '@/lib/restaurantLeads'
import { SITE_URL } from '@/lib/site'
type Db=ReturnType<typeof adminDb>
export async function bookingContext(){
 const session=await userDb();const {data:{user}}=await session.auth.getUser();if(!user)return null
 const db=adminDb();const {data:p}=await db.from('profiles').select('role,is_active,is_admin').eq('id',user.id).maybeSingle()
 if(!p?.is_active)return null
 return {db,userId:user.id,role:p.is_admin?'admin':p.role}
}
export async function dispatchBookingNotifications(db:Db,limit=15){
 const {data:jobs,error}=await db.rpc('restaurant_booking_claim_notifications',{p_limit:limit})
 if(error)return 0
 let sent=0
 for(const j of jobs||[]){
  let success=false
  try{
   const {data:link}=await db.from('telegram_links').select('chat_id').eq('user_id',j.user_id).maybeSingle()
   const {data:p}=await db.from('profiles').select('is_active').eq('id',j.user_id).maybeSingle()
   if(!link||!p?.is_active)throw Error('inactive')
   let text='',path='/dashboard/restaurant#restaurant-bookings'
   if(j.kind==='venue_new'){
    const {data:t}=await db.from('venue_tenders').select('city,event_date,guests,budget_per_guest,event_type,status').eq('id',j.entity_id).maybeSingle()
    const {data:r}=await db.from('restaurants').select('city,capacity_total,status').eq('owner_id',j.user_id).maybeSingle()
    if(t&&r&&t.status==='open'&&t.event_date>=madridToday()&&r.status==='published'&&r.city.trim().toLowerCase()===t.city.trim().toLowerCase()&&r.capacity_total>=t.guests){text='Новый запрос на зал: '+t.event_type+' · '+t.city+'\n'+t.event_date+' · '+t.guests+' гостей · бюджет '+t.budget_per_guest+' €/гость';path='/dashboard/restaurant#venue-tenders'}
   }else{
    const {data:b}=await db.from('restaurant_bookings').select('restaurant_id,client_id,event_date,event_time,guests,event_type,status').eq('id',j.entity_id).maybeSingle()
    if(b){const {data:r}=await db.from('restaurants').select('name,owner_id').eq('id',b.restaurant_id).maybeSingle()
     if(r&&j.user_id===r.owner_id&&(j.kind==='booking_new'||j.kind==='venue_selected'))text=(j.kind==='booking_new'?'Новая бронь':'Ваше предложение выбрано')+': '+b.event_type+' · '+b.event_date+' '+b.event_time.slice(0,5)+' · '+b.guests+' гостей'
     if(r&&j.user_id===b.client_id){const labels:Record<string,string>={booking_confirmed:'подтверждена',booking_declined:'отклонена',booking_completed:'завершена',booking_cancelled:'отменена'};if(labels[j.kind]){text='Бронь '+r.name+' '+labels[j.kind]+'. '+b.event_date+' '+b.event_time.slice(0,5);path='/venue-tenders#my-bookings'}}
    }
   }
   if(text){await telegramApi('sendMessage',{chat_id:link.chat_id,text,reply_markup:{inline_keyboard:[[{text:'Открыть на сайте',url:SITE_URL+path}]]}});success=true;sent++}
   // No message means no successful delivery; the lease is released for retry.
  }catch{}
  await db.rpc('restaurant_booking_ack_notification',{p_id:j.id,p_token:j.lease_token,p_sent:success})
 }
 return sent
}
export async function restaurantBookingData(db:Db,owner:string){
 const {data:r,error}=await db.from('restaurants').select('id,city,capacity_total,status').eq('owner_id',owner).maybeSingle()
 if(error)throw error
 if(!r)return {bookings:[],tenders:[]}
 const [b,t,v]=await Promise.all([
  db.from('restaurant_bookings').select('id,status,event_date,event_time,guests,event_type,package_name,price_per_guest,client_name,telegram').eq('restaurant_id',r.id).order('created_at',{ascending:false}).limit(100),
  db.from('venue_tenders').select('id,city,event_date,guests,budget_per_guest,event_type,status').ilike('city',r.city.replace(/[%_]/g,'')).eq('status','open').lte('guests',r.capacity_total).gte('event_date',madridToday()).order('event_date').limit(100),
  db.from('venue_tender_bids').select('tender_id,price_per_guest,package_position,comment').eq('restaurant_id',r.id)
 ])
 if(b.error||t.error||v.error)throw Error('Не удалось загрузить брони')
 return {bookings:(b.data||[]).map(({client_name,telegram,...row})=>contactVisible(row.status)?{...row,client_name,telegram}:row),tenders:r.status==='published'?(t.data||[]).filter(x=>x.city.trim().toLowerCase()===r.city.trim().toLowerCase()).map(x=>({...x,ownBid:(v.data||[]).find(y=>y.tender_id===x.id)||null})):[]}
}
export async function clientBookingData(db:Db,userId:string){
 const [b,t,reviews,links]=await Promise.all([
  db.from('restaurant_bookings').select('id,restaurant_id,tender_id,bid_id,status,event_date,event_time,guests,event_type,package_name,price_per_guest').eq('client_id',userId).order('created_at',{ascending:false}).limit(100),
  db.from('venue_tenders').select('id,city,event_date,guests,budget_per_guest,event_type,status').eq('client_id',userId).order('created_at',{ascending:false}).limit(100),
  db.from('restaurant_reviews').select('booking_id').eq('client_id',userId),
  db.from('telegram_links').select('user_id').eq('user_id',userId).maybeSingle()
 ])
 if(b.error||t.error||reviews.error||links.error)throw Error('Не удалось загрузить данные')
 const bs=b.data||[],ts=t.data||[],ids=Array.from(new Set(bs.map(x=>x.restaurant_id)))
 const [restaurants,bids,agreements,requests,attached]=await Promise.all([
  ids.length?db.from('restaurants').select('id,name').in('id',ids):Promise.resolve({data:[],error:null}),
  ts.length?db.from('venue_tender_bids').select('id,tender_id,restaurant_id,price_per_guest,package_position,package_name,comment').in('tender_id',ts.map(x=>x.id)):Promise.resolve({data:[],error:null}),
  db.from('request_agreements').select('request_id,specialist_id').eq('client_id',userId).not('client_signed_at','is',null).not('specialist_signed_at','is',null),
  db.from('requests').select('id,event_date,specialist_id').eq('client_id',userId).eq('status','completed'),
  bs.length?db.from('restaurant_booking_agreements').select('booking_id,request_id').in('booking_id',bs.map(x=>x.id)):Promise.resolve({data:[],error:null})
 ])
 if([restaurants,bids,agreements,requests,attached].some(x=>x.error))throw Error('Не удалось загрузить данные')
 const signed=new Set((agreements.data||[]).map(x=>x.request_id)),specIds=Array.from(new Set((requests.data||[]).filter(q=>signed.has(q.id)).map(q=>q.specialist_id)))
 const {data:specs}=specIds.length?await db.from('profiles').select('id,full_name').in('id',specIds):{data:[]}
 const names=new Map((restaurants.data||[]).map(x=>[x.id,x.name]))
 const bidRestaurantIds=Array.from(new Set((bids.data||[]).map(v=>v.restaurant_id)))
 const {data:bidOwners,error:ownerError}=bidRestaurantIds.length?await db.from('restaurants').select('id,name').in('id',bidRestaurantIds):{data:[],error:null}
 if(ownerError)throw Error('Не удалось загрузить предложения')
 const ownerNames=new Map((bidOwners||[]).map(x=>[x.id,String(x.name).toLowerCase()]))
 const anonymousPackage=(v:{restaurant_id:string;package_name:string|null;package_position:number|null})=>{if(!v.package_position)return null;const label=hideRestaurantContacts(v.package_name),owner=ownerNames.get(v.restaurant_id);return label&&campaignTextValid(label)&&owner&&!label.toLowerCase().includes(owner)?label:'Пакет '+v.package_position}
 const anonymousComment=(v:{restaurant_id:string;comment:string})=>{const owner=ownerNames.get(v.restaurant_id);return v.comment&&campaignTextValid(v.comment)&&owner&&!v.comment.toLowerCase().includes(owner)?v.comment:''}
 return {linked:Boolean(links.data),bookings:bs.map(x=>({...x,restaurant_name:names.get(x.restaurant_id)||'Ресторан',reviewed:(reviews.data||[]).some(y=>y.booking_id===x.id),agreements:(requests.data||[]).filter(q=>String(q.event_date)===x.event_date&&signed.has(q.id)).map(q=>({id:q.id,name:(specs||[]).find(s=>s.id===q.specialist_id)?.full_name||'Специалист',linked:(attached.data||[]).some(a=>a.booking_id===x.id&&a.request_id===q.id)}))})),tenders:ts.map(tender=>({...tender,bids:(bids.data||[]).filter(v=>v.tender_id===tender.id).map(v=>({id:v.id,price_per_guest:v.price_per_guest,package_name:anonymousPackage(v),comment:anonymousComment(v),...(tender.status==='selected'&&bs.some(b=>b.tender_id===tender.id&&b.bid_id===v.id)?{restaurant_name:names.get(v.restaurant_id)}:{})}))}))}
}
