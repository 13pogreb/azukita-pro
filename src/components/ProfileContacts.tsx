'use client'
import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import { COUNTRIES, PROVINCES, CITY_HINTS, type Contacts, type Geography } from '@/lib/geography'
const field='w-full bg-zinc-950 border border-zinc-700 rounded-xl p-3 text-zinc-100'
const empty={phone:'',whatsapp:'',telegram:'',instagram:'',email:''}
export default function ProfileContacts({ userId, specialist }: { userId: string; specialist: boolean }) {
  const [contact,setContact]=useState(empty)
  const [same,setSame]=useState(false)
  const [country,setCountry]=useState('España')
  const [province,setProvince]=useState('')
  const [cities,setCities]=useState<string[]>([])
  const [city,setCity]=useState('')
  const [nationwide,setNationwide]=useState(false)
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  useEffect(()=>{
    let active=true
    const db=getSupabase()
    Promise.all([db.rpc('profile_contacts',{p_id:userId}),db.auth.getUser(),specialist?db.from('profiles').select('work_country,work_province,work_cities,nationwide').eq('id',userId).single():Promise.resolve({data:null,error:null})]).then(([c,u,g])=>{
      if(!active)return
      if(c.error||g.error){setNotice('Не удалось загрузить данные');return}
      const v=(c.data?.[0]||{}) as Partial<Contacts>
      setContact({phone:v.phone||'',whatsapp:v.whatsapp||'',telegram:v.telegram||'',instagram:v.instagram||'',email:v.email||u.data.user?.email||''})
      setSame(!!v.phone&&v.phone===v.whatsapp)
      const geo=g.data as Geography|null
      if(geo){setCountry(geo.work_country||'España');setProvince(geo.work_province||'');setCities(geo.work_cities||[]);setNationwide(!!geo.nationwide)}
      setReady(true)
    }).catch(()=>{if(active)setNotice('Не удалось загрузить данные')})
    return ()=>{active=false}
  },[userId,specialist])
  async function save(e:React.FormEvent) {
    e.preventDefault();setBusy(true);setNotice('')
    try{
      const db=getSupabase()
      const r=await db.rpc('save_my_contacts',{p_phone:contact.phone,p_whatsapp:same?contact.phone:contact.whatsapp,p_telegram:contact.telegram,p_instagram:contact.instagram,p_email:contact.email})
      if(r.error)throw r.error
      if(specialist){const g=await db.from('profiles').update({work_country:country,work_province:province||null,work_cities:cities,nationwide:country==='España'&&nationwide}).eq('id',userId);if(g.error)throw g.error}
      setNotice('Сохранено')
    }catch{setNotice('Не удалось сохранить все изменения. Попробуйте ещё раз.')}finally{setBusy(false)}
  }
  function addCity(){const v=city.trim();if(v&&v.length<=80&&cities.length<30&&!cities.some(c=>c.toLowerCase()===v.toLowerCase()))setCities([...cities,v]);setCity('')}
  return <form onSubmit={save} className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 space-y-4">
    <h2 className="text-amber-400 font-semibold">Контакты</h2><p className="text-sm text-zinc-400">Видны только вам, администратору и участнику оплаченной брони.</p>
    {Object.entries({phone:'Телефон',whatsapp:'WhatsApp',telegram:'Telegram',instagram:'Instagram',email:'Email'}).map(([key,label])=><div key={key}><label className="block text-sm">{label}<input className={field} type={key==='email'?'email':key==='phone'||key==='whatsapp'?'tel':'text'} maxLength={254} disabled={!ready||busy||(key==='whatsapp'&&same)} value={key==='whatsapp'&&same?contact.phone:contact[key as keyof typeof contact]} onChange={e=>setContact({...contact,[key]:e.target.value})}/></label>{key==='whatsapp'&&<label className="flex gap-2 mt-2 text-sm"><input type="checkbox" checked={same} onChange={e=>setSame(e.target.checked)}/>Совпадает с телефоном</label>}</div>)}
    {specialist&&<><h2 className="text-amber-400 font-semibold">Где работаю</h2><label className="block text-sm">Страна<select className={field} value={country} onChange={e=>{setCountry(e.target.value);setProvince('');setCities([]);setNationwide(false)}}>{COUNTRIES.map(c=><option key={c}>{c}</option>)}</select></label>{country==='España'&&<label className="block text-sm">Провинция<select className={field} value={province} onChange={e=>setProvince(e.target.value)}><option value="">Выбрать</option>{PROVINCES.map(p=><option key={p}>{p}</option>)}</select></label>}
    <label className="block text-sm">Города<div className="flex gap-2"><input className={field} list="work-city-hints" value={city} maxLength={80} onChange={e=>setCity(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addCity()}}}/><button type="button" onClick={addCity} className="px-3 bg-zinc-700 rounded-xl">Добавить</button></div></label><datalist id="work-city-hints">{CITY_HINTS.map(c=><option key={c} value={c}/>)}</datalist><div className="flex flex-wrap gap-2">{cities.map(c=><button type="button" key={c} onClick={()=>setCities(cities.filter(x=>x!==c))} className="bg-zinc-800 rounded-full px-3 py-1">{c} ×</button>)}</div>
    {country==='España'&&<label className="flex gap-2"><input type="checkbox" checked={nationwide} onChange={e=>setNationwide(e.target.checked)}/>Выезжаю по всей Испании</label>}</>}
    <button disabled={!ready||busy} className="bg-amber-400 text-black rounded-xl px-5 py-3 font-semibold disabled:opacity-50">Сохранить контакты{specialist?' и географию':''}</button>{notice&&<p role="status">{notice}</p>}
  </form>
}
