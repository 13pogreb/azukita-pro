import { randomUUID } from 'crypto'
import { adminDb,telegramApi } from '@/lib/server/telegram'
import { campaignTextValid,validSlug,validUuid } from '@/lib/restaurants'
import { menuItem } from '@/lib/telegramMenus'
import { SITE_URL } from '@/lib/site'
import { moderateRestaurantCampaign,notifyRestaurantModerators } from '@/lib/server/restaurantCampaigns'
type Db=ReturnType<typeof adminDb>
type Reply=(chat:number,text:string,markup?:Record<string,unknown>)=>Promise<void>
type Msg={text?:string;photo?:{file_id:string}[]}
async function owner(db:Db,user:string){const {data:r,error}=await db.from('restaurants').select('id,name,slug').eq('owner_id',user).eq('status','published').maybeSingle();if(error)throw error;return r}
async function draft(db:Db,rid:string){const {data,error}=await db.from('restaurant_campaigns').select('*').eq('restaurant_id',rid).eq('status','draft').maybeSingle();if(error)throw error;return data}
async function prompt(db:Db,c:Record<string,any>,chat:number,reply:Reply){
  const cancel=[{text:'Отменить',callback_data:'rs_cancel:'+c.id}]
  if(c.draft_step==='text')return reply(chat,'Введите текст рассылки (до 500 символов, без телефона и внешних ссылок).',{inline_keyboard:[cancel]})
  if(c.draft_step==='photo')return reply(chat,'Пришлите одно фото или нажмите «Без фото».',{inline_keyboard:[[{text:'Без фото',callback_data:'rs_skip:'+c.id}],cancel]})
  if(c.draft_step==='target'){
    const {data:events}=await db.from('events').select('id,title').eq('restaurant_id',c.restaurant_id).eq('moderation_status','approved').eq('archived',false).neq('event_status','cancelled').gte('visible_until',new Date().toISOString()).order('starts_at').limit(8)
    return reply(chat,'Куда ведёт кнопка?',{inline_keyboard:[[{text:'Страница ресторана',callback_data:'rs_page:'+c.id}],...(events||[]).map(e=>[{text:e.title.slice(0,60),callback_data:'rs_target:'+e.id}]),cancel]})
  }
  const opts={inline_keyboard:[[{text:'Отправить на рассылку',callback_data:'rs_send:'+c.id}],cancel]}
  if(c.photo_file_id)await telegramApi('sendPhoto',{chat_id:chat,photo:c.photo_file_id,caption:'Предпросмотр:\n\n'+c.body,reply_markup:opts})
  else await reply(chat,'Предпросмотр:\n\n'+c.body,opts)
}
async function advance(db:Db,c:Record<string,any>,patch:Record<string,unknown>){
  const {data,error}=await db.from('restaurant_campaigns').update({...patch,version:randomUUID(),updated_at:new Date().toISOString()}).eq('id',c.id).eq('status','draft').eq('version',c.version).select('*').maybeSingle()
  if(error)throw error;return data
}
export async function handleRestaurantSubscription(db:Db,chat:number,slug:string,reply:Reply){
  if(!validSlug(slug))return reply(chat,'Ссылка недействительна.')
  const {data,error}=await db.rpc('restaurant_subscribe',{p_slug:slug,p_chat:chat})
  const s=data?.[0]
  if(error||!s)return reply(chat,'Ресторан недоступен. Попробуйте позже.')
  await reply(chat,'Вы подписаны на '+s.restaurant_name+'!\n\n'+(s.redeemed_at?'Комплимент уже получен.':s.compliment_text+'\nКод для официанта: '+s.compliment_code+'\nКод действует один раз.'),{inline_keyboard:[[{text:'Отписаться',callback_data:'rs_unsub:'+s.restaurant_id}]]})
}
export async function handleRestaurantCampaignMessage(db:Db,user:string,chat:number,message:Msg,updateId:number,reply:Reply){
  const text=(message.text||'').trim(),start=text==='📣 Рассылка'
  if(!start&&(text.startsWith('/')||menuItem('restaurant',text))){
    if(text==='⚡ Создать тендер'){const r=await owner(db,user);if(r){const c=await draft(db,r.id);if(c)await advance(db,c,{status:'cancelled'})}}
    return false
  }
  const r=await owner(db,user)
  if(start){const {data:td}=await db.from('telegram_tender_drafts').select('step,updated_at').eq('user_id',user).maybeSingle();if(td&&!['published','cancelled'].includes(td.step)&&Date.now()-Date.parse(td.updated_at)<86400000){await reply(chat,'Сначала завершите или отмените активный тендер.');return true}}
  if(!r){if(start)await reply(chat,'Сначала опубликуйте страницу ресторана.',{inline_keyboard:[[{text:'Кабинет',url:SITE_URL+'/dashboard/restaurant'}]]});return start}
  let c=await draft(db,r.id)
  if(start&&!c){const {data,error}=await db.from('restaurant_campaigns').insert({restaurant_id:r.id,last_update_id:updateId}).select('*').single();if(error){c=await draft(db,r.id);if(!c)throw error}else c=data}
  if(!c)return false
  if(start){await prompt(db,c,chat,reply);return true}
  if(c.last_update_id!=null&&c.last_update_id>=updateId)return true
  let next
  if(c.draft_step==='text'){
    if(!campaignTextValid(text)||text.length>500){await reply(chat,'Нужен текст до 500 символов без телефонов и ссылок.');return true}
    next=await advance(db,c,{body:text,draft_step:'photo',last_update_id:updateId})
  }else if(c.draft_step==='photo'){
    const photo=message.photo?.at(-1)?.file_id
    if(!photo||photo.length>500){await reply(chat,'Отправьте одно фото или нажмите «Без фото».');return true}
    next=await advance(db,c,{photo_file_id:photo,draft_step:'target',last_update_id:updateId})
  }else{await prompt(db,c,chat,reply);return true}
  if(next)await prompt(db,next,chat,reply)
  return true
}
type Callback={id:string;data?:string;from?:{id:number};message?:{chat?:{id:number;type:string}}}
export async function handleRestaurantCallback(query:Callback,reply:Reply){
  if(!query.data?.startsWith('rs_'))return false
  const chat=query.message?.chat?.id,[action,id]=query.data.split(':')
  try{
    if(!chat||query.message?.chat?.type!=='private'||query.from?.id!==chat||!validUuid(id))return true
    const db=adminDb()
    if(action==='rs_unsub'){
      const {error}=await db.from('restaurant_subscriptions').update({active:false,unsubscribed_at:new Date().toISOString()}).eq('chat_id',chat).eq('restaurant_id',id).eq('active',true)
      if(error)throw error;await reply(chat,'Вы отписались от рассылок ресторана.');return true
    }
    if(action==='rs_report'){
      const {data:subs}=await db.from('restaurant_subscriptions').select('id').eq('chat_id',chat)
      if(!subs?.length)return true
      const {data:d}=await db.from('restaurant_campaign_recipients').select('subscription_id').eq('campaign_id',id).in('subscription_id',subs.map(s=>s.id)).not('sent_at','is',null).maybeSingle()
      if(d){const {error}=await db.from('restaurant_campaign_reports').upsert({campaign_id:id,subscription_id:d.subscription_id},{onConflict:'campaign_id,subscription_id',ignoreDuplicates:true});if(error)throw error;await reply(chat,'Жалоба передана администрации.')}return true
    }
    const {data:l}=await db.from('telegram_links').select('user_id').eq('chat_id',chat).maybeSingle()
    if(!l)return true
    const {data:p}=await db.from('profiles').select('role,is_admin,is_active').eq('id',l.user_id).maybeSingle()
    if(!p?.is_active)return true
    if(action==='rs_approve'||action==='rs_reject'){
      if(!p.is_admin)return true
      const status=await moderateRestaurantCampaign(db,l.user_id,id,action==='rs_approve');await reply(chat,'Статус: '+status);return true
    }
    if(p.role!=='restaurant'||p.is_admin)return true
    const r=await owner(db,l.user_id);if(!r)return true
    const c=await draft(db,r.id);if(!c)return true
    if(action!=='rs_target'&&c.id!==id)return true
    let next
    if(action==='rs_cancel'){await advance(db,c,{status:'cancelled'});await reply(chat,'Черновик отменён.');return true}
    if(action==='rs_skip'&&c.draft_step==='photo')next=await advance(db,c,{photo_file_id:null,draft_step:'target'})
    if(action==='rs_page'&&c.draft_step==='target')next=await advance(db,c,{event_id:null,draft_step:'confirm'})
    if(action==='rs_target'&&c.draft_step==='target'){
      const {data:e}=await db.from('events').select('id').eq('id',id).eq('restaurant_id',r.id).eq('moderation_status','approved').eq('archived',false).neq('event_status','cancelled').gte('visible_until',new Date().toISOString()).maybeSingle()
      if(e)next=await advance(db,c,{event_id:id,draft_step:'confirm'})
    }
    if(action==='rs_send'&&c.draft_step==='confirm'){
      const {data,error}=await db.rpc('restaurant_queue_campaign',{p_owner:l.user_id,p_campaign:id})
      if(error){await reply(chat,error.code==='P0001'?error.message:'Не удалось поставить рассылку в очередь.');return true}
      await reply(chat,data==='pending'?'Рассылка на модерации.':'Рассылка поставлена в очередь.')
      if(data==='pending')await notifyRestaurantModerators(db).catch(()=>{})
      return true
    }
    if(next)await prompt(db,next,chat,reply)
  }catch{if(chat)await reply(chat,'Не удалось выполнить действие. Попробуйте позже.')}
  finally{await telegramApi('answerCallbackQuery',{callback_query_id:query.id}).catch(()=>{})}
  return true
}
