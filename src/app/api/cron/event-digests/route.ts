import { connection } from 'next/server'
import { createHash } from 'node:crypto'
import { cronAuthorized, adminDb } from '@/lib/server/events/auth'
import { telegramTarget } from '@/lib/server/events/telegram'
import { getCollection, collectionPost } from '@/lib/server/events/collections'
import { madridDate, scheduledCollection, MIN_SOCIAL_ITEMS, SOCIAL_ITEMS } from '@/lib/eventCollections'
import { zonedToUtcIso } from '@/lib/events'
export const maxDuration=30

// Opt-in only. Existing single-event Telegram settings/queue remain unchanged.
export async function GET(request:Request){
  await connection()
  if(!cronAuthorized(request))return Response.json({error:'unauthorized'},{status:401})
  if(process.env.VERCEL_ENV!=='production'||process.env.EVENTS_DIGEST_TG_ENABLED!=='true')return Response.json({skipped:'disabled'})
  const target=telegramTarget()
  if(!target||target.test||!process.env.SUPABASE_SERVICE_ROLE_KEY)return Response.json({skipped:'not_configured'})
  const now=new Date(), today=madridDate(now), kind=scheduledCollection(today)
  if(!kind)return Response.json({skipped:'no_collection_today'})
  const c=await getCollection(kind,today,now)
  if(c.error)return Response.json({error:'collection_unavailable'},{status:503})
  if(c.events.length<MIN_SOCIAL_ITEMS)return Response.json({skipped:'not_enough_events',kind,count:c.events.length})
  const db=adminDb()
  // Respect the global event channel daily limit at time of dispatch.
  const dayStart=zonedToUtcIso(today,'00:00')!
  const [settings,posted,digests]=await Promise.all([
    db.from('event_settings').select('tg_daily_limit,tg_autopublish').eq('id',true).maybeSingle(),
    db.from('events').select('id',{count:'exact',head:true}).gte('tg_posted_at',dayStart),
    db.from('event_digest_publications').select('id',{count:'exact',head:true}).gte('created_at',dayStart).eq('destination','telegram')
  ])
  if(settings.error||posted.error||digests.error||!settings.data)return Response.json({error:'settings_or_migration_missing'},{status:503})
  if(!settings.data.tg_autopublish)return Response.json({skipped:'telegram_autopublish_disabled'})
  if((posted.count||0)+(digests.count||0)>=(settings.data.tg_daily_limit??5))return Response.json({skipped:'daily_limit'})
  const selected=c.events.slice(0,SOCIAL_ITEMS)
  const ids=selected.map(e=>e.id)
  const fingerprint=createHash('sha256').update([...ids].sort().join(',')).digest('hex')
  const message=collectionPost(c,'telegram')
  if(message.length>4096)return Response.json({error:'text_too_long'},{status:422})
  // Atomically claim the weekly slot before external I/O. Never automatically retry an uncertain send.
  const {data:claim,error}=await db.from('event_digest_publications').insert({kind,period_start:c.range.period,destination:'telegram',fingerprint,event_ids:ids,status:'sending'}).select('id').single()
  if(error?.code==='23505')return Response.json({skipped:'duplicate',kind})
  if(error||!claim)return Response.json({error:'claim_failed'},{status:503})
  let messageId:number|null=null, status='unknown', reason='network_or_timeout'
  try{
    const response=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/sendMessage',{
      method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(12000),
      body:JSON.stringify({chat_id:target.chat,text:message,link_preview_options:{is_disabled:true}})
    })
    const payload=await response.json().catch(()=>null)
    if(payload?.ok===true&&Number.isInteger(payload.result?.message_id)){messageId=payload.result.message_id;status='sent';reason=''}
    else if(payload?.ok===false){status='failed';reason='telegram_'+String(payload.error_code||response.status)}
  }catch{/* Unknown delivery; administrator must inspect channel. */}
  const saved=await db.from('event_digest_publications').update({status,telegram_message_id:messageId,last_error:reason||null,finished_at:new Date().toISOString()}).eq('id',claim.id).eq('status','sending')
  return Response.json({kind,status,logged:!saved.error,count:ids.length},{status:status==='sent'&&!saved.error?200:502})
}
