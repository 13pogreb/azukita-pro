import { adminDb,userDb } from '@/lib/server/telegram'
import { emptyRestaurant,ratingFor,validSlug,type RestaurantForm } from '@/lib/restaurants'
import { PUBLIC_EVENT_COLUMNS,type PublicEvent } from '@/lib/events'
type Db=ReturnType<typeof adminDb>
export async function restaurantOwner(){
  const session=await userDb()
  const {data:{user}}=await session.auth.getUser()
  if(!user)return null
  const db=adminDb()
  const {data:p}=await db.from('profiles').select('role,is_active,is_admin,full_name').eq('id',user.id).maybeSingle()
  return p?.role==='restaurant'&&p.is_active===true&&p.is_admin!==true?{db,userId:user.id,name:p.full_name||''}:null
}
export async function loadRestaurantCabinet(db:Db,owner:string,name:string){
  const {data:r,error}=await db.from('restaurants').select('*').eq('owner_id',owner).maybeSingle()
  if(error)throw error
  const {data:specialistList,error:specialistError}=await db.from('profiles').select('id,full_name,category').eq('role','specialist').eq('moderation_status','approved').or('is_active.is.null,is_active.eq.true').order('full_name').limit(1000)
  if(specialistError)throw specialistError
  if(!r)return {form:{...emptyRestaurant,name},status:'draft',plan:'free',id:null,specialistList,subscribers:0,events:[],campaigns:[]}
  const [photos,packages,settings,specialists,subs,events,campaigns]=await Promise.all([
    db.from('restaurant_photos').select('url').eq('restaurant_id',r.id).eq('active',true).order('position'),
    db.from('restaurant_packages').select('name,min_guests,price_per_person,includes').eq('restaurant_id',r.id).eq('active',true).order('position'),
    db.from('restaurant_settings').select('plan,compliment_text').eq('restaurant_id',r.id).maybeSingle(),
    db.from('restaurant_specialists').select('specialist_id').eq('restaurant_id',r.id).eq('active',true),
    db.from('restaurant_subscriptions').select('id',{count:'exact',head:true}).eq('restaurant_id',r.id).eq('active',true),
    db.from('events').select('id,slug,title,starts_at,moderation_status').eq('restaurant_id',r.id).order('starts_at',{ascending:false}).limit(30),
    db.from('restaurant_campaigns').select('id,body,status,submitted_at,sent_at').eq('restaurant_id',r.id).order('created_at',{ascending:false}).limit(30)
  ])
  if([photos,packages,settings,specialists,subs,events,campaigns].some(x=>x.error))throw Error('Не удалось загрузить кабинет')
  const form:RestaurantForm={
    slug:r.slug,name:r.name,cuisine:r.cuisine,description:r.description,cover_url:r.cover_url||'',city:r.city,province:r.province,address:r.address,
    lat:r.lat,lng:r.lng,opening_hours:r.opening_hours,links:r.links,capacity_hall:r.capacity_hall,capacity_terrace:r.capacity_terrace,capacity_total:r.capacity_total,
    photos:(photos.data||[]).map(x=>x.url),packages:(packages.data||[]).map(x=>({...x,price_per_person:Number(x.price_per_person)})),specialists:(specialists.data||[]).map(x=>x.specialist_id),compliment_text:settings.data?.compliment_text||''
  }
  return {form,status:r.status,plan:settings.data?.plan||'free',id:r.id,specialistList,subscribers:subs.count||0,events:events.data||[],campaigns:campaigns.data||[]}
}
export async function loadPublicRestaurant(slug:string){
  if(!validSlug(slug))return null
  try{
    const db=adminDb()
    const {data:r,error}=await db.from('restaurants').select('id,owner_id,slug,name,cuisine,description,cover_url,city,province,address,lat,lng,opening_hours,links,capacity_hall,capacity_terrace,capacity_total,updated_at').eq('slug',slug).eq('status','published').maybeSingle()
    if(error||!r)return null
    const {data:owner}=await db.from('profiles').select('role,is_active').eq('id',r.owner_id).maybeSingle()
    if(owner?.role!=='restaurant'||owner.is_active!==true)return null
    const [photos,packages,chosen,events,reviews]=await Promise.all([
      db.from('restaurant_photos').select('url').eq('restaurant_id',r.id).eq('active',true).order('position'),
      db.from('restaurant_packages').select('position,name,min_guests,price_per_person,includes').eq('restaurant_id',r.id).eq('active',true).order('position'),
      db.from('restaurant_specialists').select('specialist_id').eq('restaurant_id',r.id).eq('active',true),
      db.from('events').select(PUBLIC_EVENT_COLUMNS).eq('restaurant_id',r.id).eq('moderation_status','approved').eq('archived',false).neq('event_status','cancelled').gte('visible_until',new Date().toISOString()).order('starts_at').limit(12),
      db.from('restaurant_reviews').select('rating,comment,created_at').eq('restaurant_id',r.id).eq('is_published',true).order('created_at',{ascending:false})
    ])
    if([photos,packages,chosen,events,reviews].some(x=>x.error))return null
    const {data:verified}=await db.rpc('restaurant_verified_specialists',{p_restaurant:r.id})
    const ids=Array.from(new Set<string>([...(chosen.data||[]).map(x=>x.specialist_id),...(verified||[]).map((x:{specialist_id:string})=>x.specialist_id)]))
    const {data:specs,error:specError}=ids.length?await db.from('profiles').select('id,full_name,category,avatar_url').in('id',ids).eq('role','specialist').eq('moderation_status','approved').or('is_active.is.null,is_active.eq.true'):{data:[],error:null}
    if(specError)return null
    // Public projection: no owner ID, subscriber IDs, plan, compliment code or private contacts.
    const {owner_id:unused,...page}=r
    void unused
    return {...page,photos:(photos.data||[]).map(p=>p.url),packages:(packages.data||[]).map(p=>({...p,price_per_person:Number(p.price_per_person)})),specialists:specs||[],events:(events.data||[]) as unknown as PublicEvent[],reviews:(reviews.data||[]).map(x=>({rating:x.rating,comment:x.comment,created_at:x.created_at})),rating:ratingFor((reviews.data||[]).map(x=>x.rating))}
  }catch{return null}
}
export async function restaurantSitemap(){
  try{
    const db=adminDb()
    const {data,error}=await db.from('restaurants').select('slug,updated_at,owner_id').eq('status','published').limit(1000)
    if(error||!data?.length)return []
    const {data:p}=await db.from('profiles').select('id').in('id',data.map(x=>x.owner_id)).eq('is_active',true).eq('role','restaurant')
    const ids=new Set((p||[]).map(x=>x.id))
    return data.filter(x=>ids.has(x.owner_id)).map(x=>({slug:x.slug,updated_at:x.updated_at}))
  }catch{return []}
}
