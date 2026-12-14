import { restaurantOwner } from '@/lib/server/restaurants'
import { mapsCoords } from '@/lib/restaurants'
// Resolves a Google Maps share link (maps.app.goo.gl) to coordinates. Only Google hosts are followed.
const ALLOWED=/^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.[a-z.]+|consent\.google\.[a-z.]+)$/
export async function GET(request:Request){
  if(!await restaurantOwner())return Response.json({error:'Доступ только ресторану'},{status:403})
  let url=new URL(request.url).searchParams.get('url')||''
  for(let hop=0;hop<6;hop++){
    let u:URL;try{u=new URL(url)}catch{break}
    if(u.protocol!=='https:'||!ALLOWED.test(u.hostname))break
    const c=mapsCoords(url)||mapsCoords(decodeURIComponent(u.searchParams.get('continue')||''));if(c)return Response.json({coords:c})
    const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(5000)}).catch(()=>null)
    const next=res?.headers.get('location');if(!next)break
    url=new URL(next,url).toString()
  }
  return Response.json({coords:null})
}
