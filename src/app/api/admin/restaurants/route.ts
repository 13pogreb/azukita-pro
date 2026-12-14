import { requireAdmin,adminDb } from '@/lib/server/events/auth'
import { moderateRestaurantCampaign } from '@/lib/server/restaurantCampaigns'
import { validUuid } from '@/lib/restaurants'
import { revalidatePath } from 'next/cache'
async function context(){const auth=await requireAdmin();if(auth instanceof Response)return auth;const db=adminDb();const {data:p}=await db.from('profiles').select('is_admin,is_active').eq('id',auth.userId).maybeSingle();return p?.is_admin&&p.is_active?{db,userId:auth.userId}:Response.json({error:'forbidden'},{status:403})}
export async function GET(){
  const ctx=await context();if(ctx instanceof Response)return ctx
  const [restaurants,settings,campaigns,reports]=await Promise.all([ctx.db.from('restaurants').select('id,name,slug,status,published_at').order('created_at',{ascending:false}),ctx.db.from('restaurant_settings').select('restaurant_id,plan'),ctx.db.from('restaurant_campaigns').select('id,restaurant_id,body,photo_file_id,event_id,status,submitted_at').in('status',['pending','queued','sent','rejected','failed']).order('submitted_at',{ascending:false}).limit(100),ctx.db.from('restaurant_campaign_reports').select('campaign_id,subscription_id,created_at,resolved_at').is('resolved_at',null).limit(100)])
  if([restaurants,settings,campaigns,reports].some(x=>x.error))return Response.json({error:'Сначала необходимо применить SQL'},{status:503})
  return Response.json({restaurants:restaurants.data,settings:settings.data,campaigns:campaigns.data,reports:reports.data})
}
export async function POST(request:Request){
  const ctx=await context();if(ctx instanceof Response)return ctx
  try{
    const x=await request.json()
    if(x.action==='moderate'&&validUuid(x.campaignId)&&typeof x.approve==='boolean')return Response.json({status:await moderateRestaurantCampaign(ctx.db,ctx.userId,x.campaignId,x.approve)})
    if(x.action==='resolve'&&validUuid(x.campaignId)&&validUuid(x.subscriptionId)){const {error}=await ctx.db.from('restaurant_campaign_reports').update({resolved_at:new Date().toISOString()}).eq('campaign_id',x.campaignId).eq('subscription_id',x.subscriptionId);if(error)throw error;return Response.json({ok:true})}
    if(!validUuid(x.restaurantId))throw Error('Неверный ресторан')
    if(x.action==='plan'&&['free','plus'].includes(x.plan)){const {error}=await ctx.db.from('restaurant_settings').update({plan:x.plan}).eq('restaurant_id',x.restaurantId);if(error)throw error;return Response.json({ok:true})}
    if(x.action==='visibility'&&['published','hidden'].includes(x.status)){
      const {data,error}=await ctx.db.from('restaurants').update({status:x.status,updated_at:new Date().toISOString()}).eq('id',x.restaurantId).not('published_at','is',null).select('slug').maybeSingle()
      if(error||!data)throw Error('Страница ещё не опубликована')
      revalidatePath('/restaurant/'+data.slug);revalidatePath('/sitemap.xml');return Response.json({ok:true})
    }
    throw Error('Неверное действие')
  }catch(e){return Response.json({error:e instanceof Error?e.message:'Ошибка'},{status:400})}
}
