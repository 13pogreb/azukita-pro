'use client'
import {useRef,useState,type FormEvent} from 'react'
import {validateBooking} from '@/lib/restaurantBookings'
import {useCurrentUser} from '@/lib/useCurrentUser'
import {RESTAURANT_EVENT_TYPES,madridToday,hideRestaurantContacts} from '@/lib/restaurantLeads'
export default function RestaurantLeadForm({slug,name,capacity,packages=[],demo=false,compact=false}:{slug:string;name:string;capacity:number;packages?:{position:number;name:string;min_guests:number;price_per_person:number}[];demo?:boolean;compact?:boolean}){
  const {user}=useCurrentUser()
  const dialog=useRef<HTMLDialogElement>(null),id=useRef<string|null>(null)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false)
  const input='w-full rounded-xl border border-zinc-300 text-zinc-900 bg-white px-3 py-3'
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return
    const f=new FormData(e.currentTarget)
    const raw={action:'create',time:String(f.get('time')||''),packagePosition:f.get('packagePosition')||null,date:String(f.get('date')||''),guests:Number(f.get('guests')),eventType:String(f.get('eventType')||''),name:String(f.get('name')||''),telegram:String(f.get('telegram')||''),consent:f.get('consent')==='on',website:String(f.get('website')||'')}
    setBusy(true);setError('')
    try{
      validateBooking(raw)
      if(capacity>0&&raw.guests>capacity)throw Error('Максимальная вместимость: '+capacity)
      if(!demo){
        id.current ||= crypto.randomUUID()
        const res=await fetch('/api/restaurant/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...raw,id:id.current,slug})})
        const data=await res.json();if(!res.ok)throw Error(data.error||'Не удалось отправить заявку')
      }
      setDone(true);id.current=null
    }catch(e){setError(e instanceof Error?e.message:'Не удалось отправить заявку')}finally{setBusy(false)}
  }
  return <><button type="button" className={compact?'bg-zinc-900 text-white rounded-full px-4 py-3 text-sm':'mt-5 inline-block rounded-full bg-zinc-900 text-white px-6 py-3'} onClick={()=>{setError('');setDone(false);dialog.current?.showModal()}}>{compact?'Праздник':'Заказать праздник'}</button>
    <dialog ref={dialog} className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-24px)] max-w-md overflow-y-auto rounded-3xl bg-white text-zinc-900 p-6 shadow-2xl backdrop:bg-black/65">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-2xl font-semibold">Заказать праздник</h2><p className="text-zinc-600 mt-1">{name}</p></div><button type="button" aria-label="Закрыть" className="rounded-full border w-10 h-10 shrink-0" onClick={()=>dialog.current?.close()}>×</button></div>
      {done?<div role="status" className="mt-6"><h3 className="text-xl font-semibold">{demo?'Демо-бронь создана':'Бронь создана!'}</h3><p className="mt-2 text-zinc-600">{demo?'Это пример: в CRM ничего не записано.':'Ответ ресторана придёт в Telegram.'}</p>{!demo&&<a href="/venue-tenders#my-bookings" className="block underline mt-3">Мои брони</a>}<button className="mt-5 w-full rounded-full bg-amber-400 py-3 font-semibold" onClick={()=>dialog.current?.close()}>Закрыть</button></div>:!demo&&!user?<div className="mt-5 space-y-3"><p>Войдите как клиент и подключите Telegram, чтобы получить ответ на бронь.</p><a className="block rounded-full bg-amber-400 p-3 text-center" href={"/auth?next="+encodeURIComponent("/restaurant/"+slug)}>Войти</a></div>:<form onSubmit={submit} className="mt-5 space-y-3">
        {demo&&<p className="text-amber-800 text-sm">Демо-режим: данные не отправляются.</p>}
        <label className="block text-sm">Дата<input name="date" type="date" min={madridToday()} required className={input}/></label>
        <label className="block text-sm">Время<input name="time" type="time" required className={input}/></label>
        <label className="block text-sm">Количество гостей<input name="guests" type="number" min="1" max={capacity||20000} required inputMode="numeric" className={input} placeholder="Например, 30"/></label>
        <label className="block text-sm">Тип события<select name="eventType" required defaultValue="" className={input}><option value="" disabled>Выберите событие</option>{RESTAURANT_EVENT_TYPES.map(t=><option key={t}>{t}</option>)}</select></label>
        <label className="block text-sm">Пакет (необязательно)<select name="packagePosition" className={input}><option value="">Без пакета</option>{packages.map(p=><option key={p.position} value={p.position}>{hideRestaurantContacts(p.name)} · {p.price_per_person} €/гость</option>)}</select></label>
        <label className="block text-sm">Ваше имя<input name="name" required maxLength={100} autoComplete="given-name" className={input}/></label>
        <label className="block text-sm">Telegram<input name="telegram" required maxLength={60} autoCapitalize="none" autoCorrect="off" className={input} placeholder="@username"/></label>
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true"/>
        <label className="flex items-start gap-2 text-xs text-zinc-600"><input name="consent" type="checkbox" required className="mt-1"/>Согласен на связь по брони через AZUKITA и передачу контакта ресторану после подтверждения. <a href="/info/privacy" target="_blank" rel="noopener noreferrer" className="underline">Политика конфиденциальности</a></label>
        {error&&<p role="alert" className="text-red-700 text-sm">{error} {error.includes('Telegram')&&<a className="underline" href="/dashboard">Личный кабинет</a>}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-full bg-amber-400 px-5 py-3 font-semibold disabled:opacity-50">{busy?'Отправка…':'Отправить бронь'}</button>
      </form>}
    </dialog>
  </>
}
