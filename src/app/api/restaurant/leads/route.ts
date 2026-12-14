import { adminDb } from '@/lib/server/telegram'
import { validSlug,validUuid } from '@/lib/restaurants'
import { validateRestaurantLead } from '@/lib/restaurantLeads'
export async function POST(request:Request){
  // Preview shares the real Supabase project. Never write celebration leads from it.
  if(process.env.VERCEL_ENV==='preview')return Response.json({error:'Демонстрационный режим: запись недоступна'},{status:403})
  try{
    const x=await request.json()
    if(!x||!validUuid(x.id)||typeof x.slug!=='string'||!validSlug(x.slug))throw Error('Проверьте данные')
    const lead=validateRestaurantLead(x)
    const {data,error}=await adminDb().rpc('restaurant_submit_lead',{p_id:x.id,p_slug:x.slug,p_date:lead.date,p_guests:lead.guests,p_type:lead.eventType,p_name:lead.name,p_telegram:lead.telegram})
    if(error)return Response.json({error:'Не удалось отправить заявку. Попробуйте позже.'},{status:503})
    if(data==='rate_limited')return Response.json({error:'Слишком много заявок. Попробуйте позже.'},{status:429})
    if(data==='unavailable')return Response.json({error:'Ресторан недоступен'},{status:404})
    if(data!=='ok')return Response.json({error:'Проверьте дату и вместимость'},{status:400})
    return Response.json({ok:true})
  }catch(e){return Response.json({error:e instanceof Error?e.message:'Проверьте данные'},{status:400})}
}
