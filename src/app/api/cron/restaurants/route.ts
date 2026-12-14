import { adminDb,telegramConfigured } from '@/lib/server/telegram'
import { cronAuthorized } from '@/lib/server/events/auth'
import { dispatchBookingNotifications } from '@/lib/server/restaurantBookings'
import { dispatchRestaurantCampaigns,notifyRestaurantModerators } from '@/lib/server/restaurantCampaigns'
export const maxDuration=60
export async function GET(request:Request){
  if(process.env.VERCEL_ENV==='preview')return Response.json({error:'preview'},{status:403})
  if(!telegramConfigured()||!process.env.CRON_SECRET)return Response.json({error:'not_configured'},{status:503})
  if(!cronAuthorized(request))return Response.json({error:'unauthorized'},{status:401})
  let sent=0
  try{const db=adminDb();await dispatchBookingNotifications(db);await notifyRestaurantModerators(db);for(let i=0;i<3;i++){const result=await dispatchRestaurantCampaigns(db);sent+=result.sent;if(!result.hasMore)break}return Response.json({sent})}catch{return Response.json({error:'delivery_failed',sent},{status:500})}
}
