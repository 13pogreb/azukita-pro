import { requireAdmin,adminDb } from '@/lib/server/events/auth'
import { validUuid } from '@/lib/restaurants'
async function context(){const auth=await requireAdmin();if(auth instanceof Response)return auth;const db=adminDb();const {data:p}=await db.from('profiles').select('is_admin,is_active').eq('id',auth.userId).maybeSingle();return p?.is_admin&&p.is_active?db:Response.json({error:'forbidden'},{status:403})}
export async function GET(){
  const ctx=await context();if(ctx instanceof Response)return ctx
  const {data,error}=await ctx.from('restaurant_leads').select('*').order('created_at',{ascending:false}).limit(500)
  return error?Response.json({error:'Лиды недоступны. Проверьте SQL.'},{status:503}):Response.json({leads:data})
}
export async function PATCH(request:Request){
  if(process.env.VERCEL_ENV==='preview')return Response.json({error:'Изменения в Preview отключены'},{status:403})
  const ctx=await context();if(ctx instanceof Response)return ctx
  const x=await request.json().catch(()=>null)
  if(!x||!validUuid(x.id)||!['new','contacted','closed'].includes(x.status))return Response.json({error:'Неверные данные'},{status:400})
  const {data,error}=await ctx.from('restaurant_leads').update({status:x.status,updated_at:new Date().toISOString()}).eq('id',x.id).select('id').maybeSingle()
  return error||!data?Response.json({error:'Не удалось сохранить статус'},{status:400}):Response.json({ok:true})
}
