import { restaurantOwner,loadRestaurantCabinet } from '@/lib/server/restaurants'
import { validateRestaurant,validUuid,restaurantMediaUrl } from '@/lib/restaurants'
import { CATEGORY_VALUES,zonedToUtcIso } from '@/lib/events'
import { revalidatePath,revalidateTag } from 'next/cache'
export async function GET(){
  const ctx=await restaurantOwner()
  if(!ctx)return Response.json({error:'Доступ только ресторану'},{status:403})
  try{return Response.json(await loadRestaurantCabinet(ctx.db,ctx.userId,ctx.name))}
  catch{return Response.json({error:'Кабинет пока недоступен. Проверьте SQL и попробуйте позже.'},{status:503})}
}
export async function POST(request:Request){
  const ctx=await restaurantOwner()
  if(!ctx)return Response.json({error:'Доступ только ресторану'},{status:403})
  try{
    const body=await request.json()
    if(body.action==='save'){
      const form=validateRestaurant(body.form,ctx.userId,process.env.NEXT_PUBLIC_SUPABASE_URL||'')
      const {data,error}=await ctx.db.rpc('restaurant_save_page',{p_owner:ctx.userId,p_data:form})
      if(error)return Response.json({error:error.code==='P0001'?error.message:error.code==='23505'?'Адрес страницы занят':'Не удалось сохранить страницу'},{status:400})
      revalidatePath('/restaurant/'+form.slug)
      revalidatePath('/sitemap.xml')
      return Response.json({id:data})
    }
    if(body.action==='redeem'){
      const code=typeof body.code==='string'?body.code.trim().toUpperCase():''
      if(!/^[A-F0-9]{12}$/.test(code))return Response.json({error:'Проверьте код'},{status:400})
      const {data,error}=await ctx.db.rpc('restaurant_redeem_compliment',{p_owner:ctx.userId,p_code:code})
      if(error)throw Error('Не удалось проверить код')
      return Response.json({redeemed:data===true})
    }
    if(body.action==='event'){
      const x=body.event
      if(!x||!validUuid(x.id)||typeof x.title!=='string'||x.title.trim().length<2||x.title.length>200||typeof x.summary!=='string'||x.summary.length>1500||!CATEGORY_VALUES.includes(x.category))throw Error('Проверьте название, описание и категорию')
      const starts=zonedToUtcIso(x.date,x.time)
      if(!starts||Date.parse(starts)<=Date.now())throw Error('Укажите будущую дату и время')
      if(x.image_url&&!restaurantMediaUrl(x.image_url,ctx.userId,process.env.NEXT_PUBLIC_SUPABASE_URL||''))throw Error('Загрузите фото события')
      const price=x.is_free===true?0:x.price_min===null?null:Number(x.price_min)
      if(price!==null&&(!Number.isFinite(price)||price<0||price>100000))throw Error('Проверьте цену')
      const {data,error}=await ctx.db.rpc('restaurant_create_event',{p_owner:ctx.userId,p_data:{id:x.id,title:x.title.trim(),summary:x.summary.trim(),category:x.category,starts_at:starts,image_url:x.image_url||'',is_free:x.is_free===true,price_min:price}})
      if(error)return Response.json({error:error.code==='P0001'?error.message:'Не удалось добавить мероприятие'},{status:400})
      revalidateTag('events','max')
      revalidatePath('/restaurant/[slug]','page')
      return Response.json({id:data})
    }
    return Response.json({error:'Неизвестное действие'},{status:400})
  }catch(e){return Response.json({error:e instanceof Error?e.message:'Ошибка сохранения'},{status:400})}
}
