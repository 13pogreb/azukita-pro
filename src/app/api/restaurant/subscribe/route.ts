import { loadPublicRestaurant } from '@/lib/server/restaurants'
import { botUsername } from '@/lib/server/telegram'
export async function GET(request:Request){
  const slug=new URL(request.url).searchParams.get('slug')||''
  if(!await loadPublicRestaurant(slug))return new Response('Ресторан недоступен',{status:404})
  try{return Response.redirect('https://t.me/'+await botUsername()+'?start=sub_'+slug,302)}catch{return new Response('Бот временно недоступен',{status:503})}
}
