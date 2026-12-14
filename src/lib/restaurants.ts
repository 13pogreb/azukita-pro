export type RestaurantPackage={name:string;min_guests:number;price_per_person:number;includes:string}
export type RestaurantLink={label:string;url:string}
export type RestaurantForm={
  slug:string;name:string;cuisine:string;description:string;cover_url:string;city:string;province:string;address:string;
  lat:number|null;lng:number|null;opening_hours:string;links:RestaurantLink[];capacity_hall:number;capacity_terrace:number;capacity_total:number;
  photos:string[];packages:RestaurantPackage[];specialists:string[];compliment_text:string
}
export const emptyRestaurant:RestaurantForm={slug:'',name:'',cuisine:'',description:'',cover_url:'',city:'',province:'',address:'',lat:null,lng:null,opening_hours:'',links:[],capacity_hall:0,capacity_terrace:0,capacity_total:0,photos:[],packages:[],specialists:[],compliment_text:''}
export const validSlug=(s:string)=>/^[a-z0-9][a-z0-9-]{1,54}[a-z0-9]$/.test(s)&&!['join','new','admin'].includes(s)
export const validUuid=(s:unknown):s is string=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
export function ratingFor(values:number[]) {
  const valid=values.filter(v=>Number.isInteger(v)&&v>=1&&v<=5)
  return valid.length>=3 ? {value:Math.round(valid.reduce((a,b)=>a+b,0)/valid.length*10)/10,count:valid.length} : null
}
export function campaignTextValid(text:string) {
  const s=text.normalize('NFKC').trim()
  return s.length>=1&&s.length<=500&&!/(https?:\/\/|www\.|t\.me|wa\.me|@[\w]|[\p{L}\d-]+\.[\p{L}]{2,}(?=[/\s\p{P}]|$)|(?:\+?\d[\s().-]*){7,})/iu.test(s)
}
export function validHttps(value:string) {
  try {const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&value.length<=500} catch{return false}
}
export function restaurantMediaUrl(value:string,owner:string,base:string) {
  try {
    const u=new URL(value), b=new URL(base)
    return u.origin===b.origin&&u.pathname.startsWith('/storage/v1/object/public/restaurant-media/'+owner+'/')&&/^[a-zA-Z0-9-]+\.(jpg|jpeg|png|webp)$/.test(u.pathname.split('/').pop()||'')&&!u.search&&!u.hash
  } catch{return false}
}
function str(v:unknown,max:number) { if(typeof v!=='string'||v.trim().length>max)throw new Error('Проверьте длину полей');return v.trim() }
function integer(v:unknown,min:number,max:number){if(typeof v!=='number'||!Number.isInteger(v)||v<min||v>max)throw new Error('Проверьте вместимость и количество гостей');return v}
function coordinate(v:unknown,max:number){if(v===null)return null;if(typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>max)throw new Error('Проверьте координаты');return v}
export function validateRestaurant(raw:unknown,owner:string,base:string):RestaurantForm&{publish:boolean} {
  if(!raw||typeof raw!=='object')throw new Error('Неверные данные')
  const x=raw as Record<string,unknown>
  const slug=str(x.slug,56),name=str(x.name,120),cover_url=str(x.cover_url,800)
  if(!validSlug(slug)||name.length<2)throw new Error('Введите название и адрес страницы латиницей (3–56 символов)')
  const hall=integer(x.capacity_hall,0,10000),terrace=integer(x.capacity_terrace,0,10000),total=integer(x.capacity_total,0,20000)
  if(total<Math.max(hall,terrace)||total>hall+terrace)throw new Error('Общая вместимость должна быть не меньше каждой зоны и не больше их суммы')
  const lat=coordinate(x.lat,90),lng=coordinate(x.lng,180)
  if((lat===null)!==(lng===null))throw new Error('Укажите обе координаты или оставьте пустыми')
  if(cover_url&&!restaurantMediaUrl(cover_url,owner,base))throw new Error('Загрузите обложку в кабинет')
  if(!Array.isArray(x.photos)||x.photos.length>5||!x.photos.every(v=>typeof v==='string'&&restaurantMediaUrl(v,owner,base)))throw new Error('Можно загрузить до 5 фотографий')
  if(!Array.isArray(x.packages)||x.packages.length>3)throw new Error('Можно создать до 3 пакетов')
  const packages=x.packages.map((p:Record<string,unknown>)=>{
    const title=str(p.name,120),includes=str(p.includes,1200),min_guests=integer(p.min_guests,1,20000),price=p.price_per_person
    if(!title||!includes||typeof price!=='number'||!Number.isFinite(price)||price<=0||price>100000||min_guests>total)throw new Error('Проверьте пакет: название, цену, вместимость и описание')
    return {name:title,includes,min_guests,price_per_person:price}
  })
  if(!Array.isArray(x.links)||x.links.length>5)throw new Error('Можно добавить до 5 ссылок')
  const links=x.links.map((p:Record<string,unknown>)=>{const label=str(p.label,60),url=str(p.url,500);if(!label||!validHttps(url))throw new Error('Укажите название и HTTPS-ссылку');return {label,url}})
  if(!Array.isArray(x.specialists)||x.specialists.length>30||!x.specialists.every(validUuid))throw new Error('Выберите до 30 специалистов')
  const result={slug,name,cover_url,cuisine:str(x.cuisine,150),description:str(x.description,3000),city:str(x.city,80),province:str(x.province,80),address:str(x.address,300),lat,lng,opening_hours:str(x.opening_hours,500),links,capacity_hall:hall,capacity_terrace:terrace,capacity_total:total,photos:x.photos as string[],packages,specialists:[...new Set(x.specialists as string[])],compliment_text:str(x.compliment_text,300),publish:x.publish===true}
  if(result.publish&&(!result.city||!result.address||!result.cover_url||!result.compliment_text))throw new Error('Для публикации заполните город, адрес, обложку и комплимент')
  return result
}
