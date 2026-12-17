import { RESTAURANT_EVENT_TYPES,madridToday,validateRestaurantLead } from '@/lib/restaurantLeads'
import { campaignTextValid } from '@/lib/restaurants'
export const BOOKING_LABELS:Record<string,string>={new:'Новая',confirmed:'Подтверждена',declined:'Отклонена',completed:'Завершена',cancelled:'Отменена'}
export const bookingNext=(status:string)=>status==='new'?['confirmed','declined']:status==='confirmed'?['completed','cancelled']:[]
export const contactVisible=(status:string)=>status==='confirmed'||status==='completed'
export function bookingTime(value:unknown){if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('Укажите время');return value}
export function packagePosition(v:unknown){if(v===null||v===undefined||v==='')return null;const n=Number(v);if(!Number.isInteger(n)||n<1||n>3)throw Error('Проверьте пакет');return n}
export function validateBooking(raw:Record<string,unknown>){return {...validateRestaurantLead(raw),time:bookingTime(raw.time),packagePosition:packagePosition(raw.packagePosition)}}
export function validateVenue(raw:Record<string,unknown>,now=new Date()){
 const city=typeof raw.city==='string'?raw.city.trim():'',date=typeof raw.date==='string'?raw.date:'',dt=new Date(date+'T00:00:00Z')
 if(city.length<2||city.length>80||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(dt.getTime())||dt.toISOString().slice(0,10)!==date||date<madridToday(now))throw Error('Укажите город и дату')
 const guests=Number(raw.guests),budget=Number(raw.budget)
 if(!Number.isInteger(guests)||guests<1||guests>20000||!Number.isFinite(budget)||budget<=0||budget>100000)throw Error('Проверьте гостей и бюджет')
 const eventType=String(raw.eventType||'');if(!(RESTAURANT_EVENT_TYPES as readonly string[]).includes(eventType))throw Error('Укажите тип события')
 return {city,date,guests,budget,eventType}
}
export function validateBid(raw:Record<string,unknown>){
 const price=Number(raw.price),comment=typeof raw.comment==='string'?raw.comment.trim():''
 if(!Number.isFinite(price)||price<=0||price>100000||comment.length>500||(comment&&!campaignTextValid(comment)))throw Error('Проверьте цену и комментарий: без телефонов и ссылок')
 return {price,comment,packagePosition:packagePosition(raw.packagePosition)}
}
export type BookingView={id:string;restaurant_id?:string;restaurant_name?:string;status:string;event_date:string;event_time:string;guests:number;event_type:string;package_name?:string|null;price_per_guest?:number|null;client_name?:string;telegram?:string;reviewed?:boolean;agreements?:{id:string;name:string;linked:boolean}[]}
export type VenueView={id:string;city:string;event_date:string;guests:number;budget_per_guest:number;event_type:string;status:string;bids?:{id:string;price_per_guest:number;package_name?:string|null;comment:string;restaurant_name?:string}[];ownBid?:{price_per_guest:number;package_position:number|null;comment:string}|null}
