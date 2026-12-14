import type { BookingPanelData } from '@/components/restaurant/BookingPanels'
import type { PublicEvent } from '@/lib/events'
import type { RestaurantForm } from '@/lib/restaurants'
export const DEMO_SLUG='azukita-demo-restaurant'
export function isRestaurantPreview(slug:string){return process.env.VERCEL_ENV==='preview'&&slug===DEMO_SLUG}
const photo=(id:string)=>'https://images.unsplash.com/'+id+'?auto=format&fit=crop&w=1400&q=80'
const cover=photo('photo-1777270695079-2ee60686f60e')
const terrace=photo('photo-1791540143282-35792eb97eca')
const food=photo('photo-1771342753098-92aa14aa0619')
const hall=photo('photo-1777502286448-35389817f504')
const night=photo('photo-1766589152660-897cd4ef5222')
export const demoForm:RestaurantForm={
 slug:DEMO_SLUG,name:'Mar de Sol',cuisine:'Средиземноморская кухня',city:'Torrevieja',province:'Alicante',
 description:'Тёплый свет, живая музыка и средиземноморская кухня. Место для семейных ужинов, камерных свадеб и праздничных вечеров на Коста-Бланке.\n\nНаш зал и зелёная терраса созданы для встреч, которые хочется запомнить.',
 cover_url:cover,photos:[terrace,food,hall,night],address:'Paseo Marítimo (демонстрационный адрес)',lat:null,lng:null,opening_hours:'Вт–Вс 12:00–23:00',links:[],capacity_hall:70,capacity_terrace:40,capacity_total:100,
 packages:[{name:'Средиземноморский вечер',min_guests:10,price_per_person:45,includes:'Три закуски, основное блюдо, десерт и приветственный напиток.'},{name:'Семейный праздник',min_guests:20,price_per_person:65,includes:'Банкетное меню, сервировка, торт и отдельная зона.'},{name:'Особенный день',min_guests:40,price_per_person:95,includes:'Эксклюзивное меню, декор, терраса и координация вечера.'}],
 specialists:['demo-dj','demo-photo'],compliment_text:'Бокал фирменного лимонада в подарок при первом визите.'
}
const specialists=[{id:'demo-dj',full_name:'Алекс · DJ',category:'DJ',avatar_url:null},{id:'demo-photo',full_name:'Мария · фотограф',category:'Фотограф',avatar_url:null}]
function demoEvents(){
 const date=(days:number)=>new Date(Date.now()+days*86400000).toISOString()
 return [{id:'demo-jazz',slug:'demo-jazz',title:'Jazz & Wine — вечер живой музыки',starts_at:date(8),image_url:night},{id:'demo-dinner',slug:'demo-dinner',title:'Гастрономический ужин у моря',starts_at:date(15),image_url:food}] as PublicEvent[]
}
export function demoPublicRestaurant(){
 return {...demoForm,id:'demo-restaurant',updated_at:new Date().toISOString(),rating:null,packages:demoForm.packages.map((p,i)=>({...p,position:i+1})),reviews:[{rating:5,comment:'Красивый зал и прекрасный вечер. Спасибо за праздник!',created_at:new Date().toISOString()}],specialists,events:demoEvents()}
}
export function demoCabinet(){
 return {form:demoForm,status:'published',plan:'free',id:'demo-restaurant',subscribers:24,specialistList:specialists,events:demoEvents().map(e=>({id:e.id,slug:e.slug,title:e.title,moderation_status:'approved'})),bookingDemo:demoBookingData(),campaigns:[{id:'demo-campaign',body:'Приглашаем на гастрономический ужин!',status:'pending'}]}
}

export function demoBookingData():BookingPanelData{
 const day=new Date(Date.now()+14*86400000).toISOString().slice(0,10)
 return {linked:true,bookings:[{id:'demo-new',status:'new',event_date:day,event_time:'18:00',guests:40,event_type:'Юбилей',package_name:'Семейный праздник',price_per_guest:65},{id:'demo-completed',status:'completed',restaurant_name:'Mar de Sol',event_date:'2026-11-15',event_time:'19:00',guests:25,event_type:'День рождения',reviewed:true}],tenders:[{id:'demo-venue',city:'Torrevieja',event_date:day,guests:35,budget_per_guest:65,event_type:'День рождения',status:'open',bids:[{id:'demo-1',price_per_guest:55,package_name:'Пакет 1',comment:'Банкет и приветственный напиток.'},{id:'demo-2',price_per_guest:65,package_name:'Пакет 2',comment:'Банкет и отдельная зона.'}]}]}
}
