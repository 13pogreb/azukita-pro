import { bookingContext,clientBookingData,restaurantBookingData,dispatchBookingNotifications } from '@/lib/server/restaurantBookings'
import { validSlug,validUuid } from '@/lib/restaurants'
import { validateBooking,validateVenue,validateBid,bookingTime } from '@/lib/restaurantBookings'
import { normalizeTelegram } from '@/lib/restaurantLeads'
import { after } from 'next/server'
import { EVENT_CITIES } from '@/lib/events'
import { revalidatePath } from 'next/cache'
export async function GET(){
 if(process.env.VERCEL_ENV==='preview')return Response.json({error:'Демо-режим'},{status:403})
 const ctx=await bookingContext();if(!ctx)return Response.json({error:'Войдите в аккаунт'},{status:401})
 try{
  if(ctx.role==='client')return Response.json(await clientBookingData(ctx.db,ctx.userId))
  if(ctx.role==='restaurant')return Response.json(await restaurantBookingData(ctx.db,ctx.userId))
  if(ctx.role==='admin'){
   const [b,r]=await Promise.all([ctx.db.from('restaurant_bookings').select('*').order('created_at',{ascending:false}).limit(500),ctx.db.from('restaurants').select('id,name')])
   if(b.error||r.error)throw Error('Не удалось загрузить брони')
   return Response.json({bookings:(b.data||[]).map(x=>({...x,restaurant_name:(r.data||[]).find(y=>y.id===x.restaurant_id)?.name||'Ресторан'}))})
  }
  return Response.json({error:'Доступ запрещён'},{status:403})
 }catch{return Response.json({error:'Данные пока недоступны'},{status:503})}
}
export async function POST(request:Request){
 if(process.env.VERCEL_ENV==='preview')return Response.json({error:'На превью база не изменяется'},{status:403})
 const ctx=await bookingContext();if(!ctx)return Response.json({error:'Войдите в аккаунт клиента'},{status:401})
 try{
  const x=await request.json();let result
  if(ctx.role==='client'){
   if(x.action==='create'&&validUuid(x.id)&&typeof x.slug==='string'&&validSlug(x.slug)){
    const b=validateBooking(x)
    result=await ctx.db.rpc('restaurant_booking_create',{p_id:x.id,p_client:ctx.userId,p_slug:x.slug,p_date:b.date,p_time:b.time,p_guests:b.guests,p_type:b.eventType,p_name:b.name,p_telegram:b.telegram,p_package:b.packagePosition})
   }else if(x.action==='venue'&&validUuid(x.id)){
    const v=validateVenue(x);if(!EVENT_CITIES.some(c=>c.name===v.city))throw Error('Выберите город из списка')
    result=await ctx.db.rpc('restaurant_venue_create',{p_id:x.id,p_client:ctx.userId,p_city:v.city,p_date:v.date,p_guests:v.guests,p_budget:v.budget,p_type:v.eventType})
   }else if(x.action==='choose'&&validUuid(x.tenderId)&&validUuid(x.bidId)){
    const name=typeof x.name==='string'?x.name.trim():'',telegram=typeof x.telegram==='string'?normalizeTelegram(x.telegram):''
    if(name.length<2||name.length>100||!/^[A-Za-z0-9_]{5,32}$/.test(telegram)||x.consent!==true)throw Error('Укажите имя и Telegram')
    result=await ctx.db.rpc('restaurant_venue_choose',{p_client:ctx.userId,p_tender:x.tenderId,p_bid:x.bidId,p_time:bookingTime(x.time),p_name:name,p_telegram:telegram})
   }else if(x.action==='review'&&validUuid(x.bookingId)){
    if(!Number.isInteger(x.rating)||x.rating<1||x.rating>5||typeof x.comment!=='string'||x.comment.length>1000)throw Error('Проверьте отзыв')
    result=await ctx.db.rpc('restaurant_booking_review',{p_client:ctx.userId,p_booking:x.bookingId,p_rating:x.rating,p_comment:x.comment})
   }else if(x.action==='agreement'&&validUuid(x.bookingId)&&validUuid(x.requestId)){
    result=await ctx.db.rpc('restaurant_booking_link_agreement',{p_client:ctx.userId,p_booking:x.bookingId,p_request:x.requestId})
   }
  }else if(ctx.role==='restaurant'){
   if(x.action==='status'&&validUuid(x.bookingId)&&['confirmed','declined','completed','cancelled'].includes(x.status)){
    result=await ctx.db.rpc('restaurant_booking_status',{p_owner:ctx.userId,p_booking:x.bookingId,p_status:x.status})
   }else if(x.action==='bid'&&validUuid(x.tenderId)){
    const b=validateBid(x);result=await ctx.db.rpc('restaurant_venue_bid',{p_owner:ctx.userId,p_tender:x.tenderId,p_price:b.price,p_package:b.packagePosition,p_comment:b.comment})
   }
  }
  if(!result)return Response.json({error:'Действие недоступно'},{status:403})
  if(result.error)return Response.json({error:result.error.code==='P0001'?result.error.message:'Не удалось сохранить'},{status:400})
  if(result.data===false)return Response.json({error:'Соглашение уже связано с другой бронью'},{status:409})
  if(['create','venue','choose','status'].includes(x.action))after(async()=>{await dispatchBookingNotifications(ctx.db).catch(()=>{})})
  if(['review','agreement','status'].includes(x.action))revalidatePath('/restaurant/[slug]','page')
  return Response.json({ok:true,id:result.data})
 }catch(e){return Response.json({error:e instanceof Error?e.message:'Проверьте данные'},{status:400})}
}
