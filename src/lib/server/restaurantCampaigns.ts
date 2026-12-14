import { adminDb,telegramApi } from '@/lib/server/telegram'
import { SITE_URL } from '@/lib/site'
type Db=ReturnType<typeof adminDb>
export async function notifyRestaurantModerators(db:Db){
  const {data:pending,error}=await db.from('restaurant_campaigns').select('id,body,photo_file_id,restaurant_id,event_id').eq('status','pending').is('moderation_notified_at',null).limit(20)
  if(error)throw error
  const {data:admins}=await db.from('profiles').select('id').eq('is_admin',true).eq('is_active',true)
  if(!admins?.length)return
  const {data:links}=await db.from('telegram_links').select('chat_id').in('user_id',admins.map(a=>a.id))
  for(const c of pending||[]){
    const {data:r}=await db.from('restaurants').select('name,slug').eq('id',c.restaurant_id).single()
    if(!r)continue
    const {data:event}=c.event_id?await db.from('events').select('title').eq('id',c.event_id).maybeSingle():{data:null}
    const text='Модерация рассылки · '+r.name+'\n\n'+c.body+'\n\nКнопка: '+(event?.title||'Страница ресторана')
    const markup={inline_keyboard:[[{text:'Одобрить',callback_data:'rs_approve:'+c.id},{text:'Отклонить',callback_data:'rs_reject:'+c.id}]]}
    let delivered=false
    for(const l of links||[])try{await telegramApi(c.photo_file_id?'sendPhoto':'sendMessage',{chat_id:l.chat_id,...(c.photo_file_id?{photo:c.photo_file_id,caption:text.slice(0,1024)}:{text}),reply_markup:markup});delivered=true}catch{}
    if(delivered)await db.from('restaurant_campaigns').update({moderation_notified_at:new Date().toISOString()}).eq('id',c.id).eq('status','pending')
  }
}
export async function dispatchRestaurantCampaigns(db:Db){
  const {data:jobs,error}=await db.rpc('restaurant_claim_delivery',{p_limit:20})
  if(error)throw error
  let sent=0
  for(const job of jobs||[]){
    let outcome='retry'
    try{
      const [{data:c,error:ce},{data:s,error:se}]=await Promise.all([db.from('restaurant_campaigns').select('*').eq('id',job.campaign_id).single(),db.from('restaurant_subscriptions').select('id,chat_id,active,restaurant_id').eq('id',job.subscription_id).single()])
      if(ce||se)throw Error('load delivery')
      const {data:r,error:re}=await db.from('restaurants').select('id,name,slug,owner_id,status').eq('id',c.restaurant_id).single()
      if(re)throw re
      const {data:p,error:pe}=await db.from('profiles').select('role,is_active').eq('id',r.owner_id).single()
      if(pe)throw pe
      if(!s.active||s.restaurant_id!==r.id||r.status!=='published'||p.role!=='restaurant'||!p.is_active||c.status!=='queued')outcome='suppressed'
      else{
        let url=SITE_URL+'/restaurant/'+r.slug,label='Страница ресторана'
        if(c.event_id){
          const {data:e,error:ee}=await db.from('events').select('slug,starts_at').eq('id',c.event_id).eq('restaurant_id',r.id).eq('moderation_status','approved').eq('archived',false).neq('event_status','cancelled').gte('visible_until',new Date().toISOString()).maybeSingle()
          if(ee)throw ee
          if(e){url=SITE_URL+'/events/'+e.slug;label='Открыть событие'}
        }
        const text=r.name+'\n\n'+c.body
        await telegramApi(c.photo_file_id?'sendPhoto':'sendMessage',{chat_id:s.chat_id,...(c.photo_file_id?{photo:c.photo_file_id,caption:text}:{text}),reply_markup:{inline_keyboard:[[{text:label,url}],[{text:'Отписаться',callback_data:'rs_unsub:'+r.id},{text:'Пожаловаться',callback_data:'rs_report:'+c.id}]]}})
        outcome='sent'
      }
    }catch(e){if(e instanceof Error&&/blocked by the user|chat not found|user is deactivated/i.test(e.message))outcome='suppressed'}
    const {data:ack,error:ae}=await db.rpc('restaurant_finish_delivery',{p_campaign:job.campaign_id,p_subscription:job.subscription_id,p_token:job.lease_token,p_outcome:outcome})
    if(ae||ack!==true)throw Error('Delivery acknowledgement failed')
    if(outcome==='sent')sent++
  }
  return {sent,hasMore:(jobs||[]).length===20}
}
export async function moderateRestaurantCampaign(db:Db,admin:string,id:string,approve:boolean){
  const {data,error}=await db.rpc('restaurant_moderate_campaign',{p_admin:admin,p_campaign:id,p_approve:approve})
  if(error)throw Error(error.code==='P0001'?error.message:'Ошибка модерации')
  const {data:c}=await db.from('restaurant_campaigns').select('restaurant_id').eq('id',id).maybeSingle()
  if(c){const {data:r}=await db.from('restaurants').select('owner_id').eq('id',c.restaurant_id).maybeSingle();if(r){const {data:l}=await db.from('telegram_links').select('chat_id').eq('user_id',r.owner_id).maybeSingle();if(l)await telegramApi('sendMessage',{chat_id:l.chat_id,text:'Статус рассылки: '+(({queued:'одобрена, отправляется',rejected:'отклонена',failed:'нет получателей',sent:'отправлена'} as Record<string,string>)[String(data)]||String(data))}).catch(()=>{})}}
  return data as string
}
