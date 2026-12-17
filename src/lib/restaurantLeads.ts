export const RESTAURANT_EVENT_TYPES=['День рождения','Свадьба','Юбилей','Корпоратив','Детский праздник','Другое'] as const
export function normalizeTelegram(v:string){return v.trim().replace(/^https?:\/\/t\.me\//i,'').replace(/^@/,'')}
export function madridToday(now=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)}
export function validateRestaurantLead(value:unknown,now=new Date()){
  if(!value||typeof value!=='object')throw Error('Заполните форму')
  const x=value as Record<string,unknown>
  if(x.website)throw Error('Не удалось отправить заявку')
  const date=typeof x.date==='string'?x.date:''
  const dt=new Date(date+'T00:00:00Z')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(dt.getTime())||dt.toISOString().slice(0,10)!==date||date<madridToday(now))throw Error('Укажите корректную будущую дату')
  const guests=x.guests
  if(typeof guests!=='number'||!Number.isInteger(guests)||guests<1||guests>20000)throw Error('Укажите количество гостей')
  if(typeof x.eventType!=='string'||!(RESTAURANT_EVENT_TYPES as readonly string[]).includes(x.eventType))throw Error('Выберите тип события')
  const name=typeof x.name==='string'?x.name.trim():''
  if(name.length<2||name.length>100)throw Error('Укажите имя')
  const telegram=typeof x.telegram==='string'?normalizeTelegram(x.telegram):''
  if(!/^[a-zA-Z0-9_]{5,32}$/.test(telegram))throw Error('Укажите имя пользователя Telegram, например @username')
  if(x.consent!==true)throw Error('Подтвердите согласие на связь')
  return {date,guests,eventType:x.eventType,name,telegram}
}
export function hideRestaurantContacts(value:string|null|undefined){
  return (value||'').replace(/(?:https?:\/\/|www\.|t\.me\/|wa\.me\/)[^\s]+/gi,'').replace(/@[\w]{5,32}|[\p{L}\d-]+\.[\p{L}]{2,}(?=[/\s\p{P}]|$)/giu,'').replace(/(?:\+|00)?\d(?:[\s().-]*\d){6,14}(?!\d)/g,'').trim()
}
