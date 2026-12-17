import { ImageResponse } from 'next/og'
import { connection } from 'next/server'
import { COLLECTIONS, isCollectionKind, rangeLabel, SOCIAL_ITEMS } from '@/lib/eventCollections'
import { getCollection } from '@/lib/server/events/collections'
import { cityRu, formatEventPrice, formatEventWhen } from '@/lib/events'
import { Brand, OG_FONT_FAMILY, loadOgFonts } from '@/lib/og/card'
import { truncate } from '@/lib/site'

export async function GET(request:Request,{params}:{params:Promise<{kind:string}>}){
  await connection()
  const {kind}=await params
  if(!isCollectionKind(kind))return new Response('Not found',{status:404})
  const c=await getCollection(kind,new URL(request.url).searchParams.get('date')||undefined)
  if(c.error||!c.events.length)return new Response('No confirmed events',{status:c.error?503:404})
  const items=c.events.slice(0,SOCIAL_ITEMS)
  return new ImageResponse(
    <div style={{width:'100%',height:'100%',display:'flex',flexDirection:'column',padding:64,color:'#fff',background:'linear-gradient(145deg,#322713,#101010 55%,#090909)',fontFamily:OG_FONT_FAMILY}}>
      <div style={{display:'flex',color:'#f5c674',fontSize:28,fontWeight:600,letterSpacing:4}}>ДАВАЙ СХОДИМ?</div>
      <div style={{display:'flex',fontSize:kind==='language'?55:65,fontWeight:600,lineHeight:1.04,marginTop:28,marginBottom:15}}>{COLLECTIONS[kind].title}</div>
      <div style={{display:'flex',fontSize:28,color:'#e8c78b',marginBottom:34}}>{rangeLabel(c.range.from,c.range.to)} · Коста-Бланка и Валенсия</div>
      <div style={{display:'flex',flexDirection:'column',gap:15,flex:1}}>
        {items.map(e=><div key={e.id} style={{display:'flex',flexDirection:'column',justifyContent:'center',height:185,padding:'20px 24px',border:'1px solid #68532e',borderRadius:18,background:'#191816'}}>
          <div style={{display:'flex',fontSize:36,fontWeight:600,lineHeight:1.08}}>{truncate(e.title,78)}</div>
          <div style={{display:'flex',fontSize:24,color:'#f2cf89',marginTop:10}}>{truncate([cityRu(e.city),formatEventWhen(e)].join(' · '),72)}</div>
          <div style={{display:'flex',fontSize:23,color:'#ddd',marginTop:5}}>{truncate(formatEventPrice(e),48)}</div>
        </div>)}
      </div>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginTop:24}}><Brand size={25}/><div style={{display:'flex',fontSize:27,color:'#f2cf89'}}>azukita.pro/events</div></div>
    </div>,{width:1080,height:1350,fonts:await loadOgFonts(),headers:{'Cache-Control':'no-store'}})
}
