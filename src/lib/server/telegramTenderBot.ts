import { randomUUID } from 'crypto'
import { adminDb } from '@/lib/server/telegram'
import { type BotRole, roleKeyboard, menuItem } from '@/lib/telegramMenus'
import { canCreateTender, categoriesFromProfiles, parseTenderDate, parseTenderBudget, CREATE_TENDER, CANCEL_TENDER, NEXT_TENDER, PUBLISH_TENDER } from '@/lib/telegramTenderFlow'
import { dispatchTenderNotifications } from '@/lib/server/tenderNotifications'
import { SITE_URL } from '@/lib/site'

type Db = ReturnType<typeof adminDb>
type Reply = (chatId: number, text: string, markup?: Record<string,unknown>) => Promise<void>
type Step = 'categories'|'eventType'|'date'|'city'|'budget'|'description'|'name'|'phone'|'confirm'|'published'|'cancelled'
type Payload = {
  categories: string[]; budgets: Record<string,number>; eventType?: string; date?: string; city?: string;
  description?: string; name?: string; phone?: string
}
type Draft = { user_id:string; chat_id:number; version:string; step:Step; payload:Payload; last_update_id:number; updated_at:string }
const ttl = 24 * 60 * 60 * 1000
const keyboard = (rows:string[][]) => ({ keyboard: rows.map(row => row.map(text=>({text}))), resize_keyboard: true, is_persistent: true })
const active = (d:Draft | null) => d && d.step !== 'published' && d.step !== 'cancelled' && Date.now()-Date.parse(d.updated_at)<ttl
const nextBudget = (p:Payload) => p.categories.find(cat => !Object.hasOwn(p.budgets,cat))
const todayMadrid = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())

async function catalog(db:Db) {
  const {data,error} = await db.from('profiles').select('category').eq('role','specialist').eq('moderation_status','approved').or('is_active.is.null,is_active.eq.true')
  if (error) throw error
  return categoriesFromProfiles(data || [])
}

async function prompt(db:Db, d:Draft, chat:number, reply:Reply) {
  const p = d.payload
  const simple = keyboard([[CANCEL_TENDER]])
  switch(d.step) {
    case 'categories': {
      const categories = await catalog(db)
      if (!categories.length) return reply(chat,'Сейчас нет доступных категорий специалистов.',simple)
      const rows:string[][] = []
      for (let i=0;i<categories.length;i+=2) rows.push(categories.slice(i,i+2).map(c=>p.categories.includes(c) ? '✅ '+c : c))
      return reply(chat,'Выберите одну или несколько категорий услуг (до 5). Повторное нажатие снимает выбор. Затем нажмите «Далее».',keyboard([...rows,[NEXT_TENDER,CANCEL_TENDER]]))
    }
    case 'eventType': return reply(chat,'Какое мероприятие? Например: свадьба, день рождения, корпоратив.',simple)
    case 'date': return reply(chat,'Введите дату мероприятия в формате ДД.ММ.ГГГГ (например, 20.06.2027).',simple)
    case 'city': {
      const {data,error} = await db.from('profiles').select('category,work_cities,location').eq('role','specialist').eq('moderation_status','approved').or('is_active.is.null,is_active.eq.true')
      if (error) throw error
      const profiles = (data || []) as { category: string | null; work_cities: string[] | null; location: string | null }[]
      const cities = [...new Set(profiles.filter(spec=>categoriesFromProfiles([spec]).some(c=>p.categories.includes(c)))
        .flatMap(spec=>spec.work_cities?.length ? spec.work_cities : [spec.location || ''])
        .map(c=>c.trim()).filter(Boolean))].sort().slice(0,24)
      const rows:string[][] = []
      for(let i=0;i<cities.length;i+=2) rows.push(cities.slice(i,i+2))
      return reply(chat,'Выберите город из анкет специалистов или введите его латиницей (например, Torrevieja).',keyboard([...rows,[CANCEL_TENDER]]))
    }
    case 'budget': return reply(chat,'Укажите бюджет в евро для категории «'+ nextBudget(p) +'» (минимум 100 €). Это бюджет только этой услуги.',simple)
    case 'description': return reply(chat,'Опишите задачу (от 10 до 1300 символов). Не включайте личные контакты.',simple)
    case 'name': return reply(chat,'Укажите ваше имя или название ресторана для связи после выбора победителя.',simple)
    case 'phone': return reply(chat,'Укажите телефон для связи. Он не попадёт в публичное описание.',simple)
    case 'confirm': {
      const budgets = p.categories.map(c=>c+': '+p.budgets[c]+' €').join('\n')
      return reply(chat,'Проверьте перед публикацией:\n\n'+budgets+'\nТип: '+p.eventType+'\nДата: '+p.date+'\nГород: '+p.city+'\nОписание: '+p.description+'\n\nВсего тендеров: '+p.categories.length+'.',keyboard([[PUBLISH_TENDER,CANCEL_TENDER]]))
    }
  }
}

export async function handleTelegramTender(db:Db, userId:string, role:BotRole, chat:number, text:string, updateId:number, reply:Reply):Promise<boolean> {
  if (!canCreateTender(role)) return false
  if (text.startsWith('/') && text !== '/cancel') return false
  if (text !== CREATE_TENDER && menuItem(role,text)) return false
  const {data,error} = await db.from('telegram_tender_drafts').select('*').eq('user_id',userId).maybeSingle()
  if (error) {
    if (text === CREATE_TENDER) { await reply(chat,'Создание тендеров пока недоступно. Попробуйте позже.'); return true }
    return false
  }
  let d = data as Draft | null
  const open = active(d) && d?.chat_id === chat
  if (d && d.chat_id === chat && d.last_update_id === updateId) return true
  if (open && d && d.last_update_id > updateId) return true
  if (text === CREATE_TENDER) {
    if (open && d) { await prompt(db,d,chat,reply); return true }
    const row = { user_id:userId,chat_id:chat,version:randomUUID(),step:'categories',payload:{categories:[],budgets:{}},last_update_id:updateId,updated_at:new Date().toISOString(),tender_ids:[] }
    // Existing row is replaced only if its version is still current.
    const result = d
      ? await db.from('telegram_tender_drafts').update(row).eq('user_id',userId).eq('version',d.version).select('*').maybeSingle()
      : await db.from('telegram_tender_drafts').insert(row).select('*').single()
    if (result.error || !result.data) { await reply(chat,'Попробуйте ещё раз открыть создание тендера.'); return true }
    d = result.data as Draft
    await prompt(db,d,chat,reply)
    return true
  }
  if (!open || !d) return false
  const current = d
  const save = async (step:Step,payload:Payload) => {
    const {data:updated,error:saveError} = await db.from('telegram_tender_drafts')
      .update({step,payload,version:randomUUID(),last_update_id:updateId,updated_at:new Date().toISOString()})
      .eq('user_id',userId).eq('chat_id',chat).eq('version',current.version).select('*').maybeSingle()
    if (saveError) throw saveError
    return updated as Draft | null
  }
  if (text === CANCEL_TENDER || text === '/cancel') {
    if (await save('cancelled',{categories:[],budgets:{}})) await reply(chat,'Создание отменено. Тендеры не опубликованы.',roleKeyboard(role))
    return true
  }
  if (!text) { await prompt(db,d,chat,reply); return true }
  const p:Payload = {...d.payload,categories:[...d.payload.categories],budgets:{...d.payload.budgets}}
  let step = d.step
  const invalid = async (msg:string) => { await reply(chat,msg); await prompt(db,current,chat,reply); return true }
  const contactsStep = async () => {
    const { data:profile,error:profileError } = await db.from('profiles').select('full_name,phone').eq('id',userId).maybeSingle()
    if (profileError) throw profileError
    if (!profile?.full_name?.trim()) return 'name' as const
    if ((profile?.phone || '').replace(/\D/g,'').length<6) return 'phone' as const
    return 'confirm' as const
  }
  switch(step) {
    case 'categories': {
      if (text === NEXT_TENDER) {
        if (!p.categories.length) return invalid('Сначала выберите хотя бы одну категорию.')
        step='eventType'
      } else {
        const c = text.replace(/^✅ /,'')
        if (!(await catalog(db)).includes(c)) return invalid('Выберите категорию кнопкой.')
        if (p.categories.includes(c)) p.categories=p.categories.filter(x=>x!==c)
        else if (p.categories.length<5) p.categories.push(c)
        else return invalid('Можно выбрать не больше 5 категорий.')
      }
      break
    }
    case 'eventType':
      if (text.length>100) return invalid('Тип мероприятия слишком длинный.')
      p.eventType=text; step='date'; break
    case 'date': {
      const date=parseTenderDate(text,todayMadrid())
      if (!date) return invalid('Введите действительную дату: не раньше сегодня и не дальше двух лет.')
      p.date=date; step='city'; break
    }
    case 'city':
      if (text.length>120) return invalid('Название города слишком длинное.')
      p.city=text; step='budget'; break
    case 'budget': {
      const budget=parseTenderBudget(text)
      if (budget===null) return invalid('Введите число от 100 до 1 000 000 €.')
      const cat=nextBudget(p)
      if (!cat) return invalid('Ошибка черновика. Отмените и создайте новый.')
      p.budgets={...p.budgets,[cat]:budget}
      if (!nextBudget(p)) step='description'
      break
    }
    case 'description':
      if (text.length<10 || text.length>1300) return invalid('Описание должно быть от 10 до 1300 символов.')
      p.description=text; step=await contactsStep(); break
    case 'name':
      if (text.length>120) return invalid('Имя слишком длинное.')
      p.name=text; step='phone'; break
    case 'phone':
      if (text.length>40 || text.replace(/\D/g,'').length<6) return invalid('Проверьте номер телефона.')
      p.phone=text; step='confirm'; break
    case 'confirm': {
      if (text!==PUBLISH_TENDER) return invalid('Нажмите «Опубликовать» или «Отменить создание».')
      const {data:ids,error:publishError}=await db.rpc('telegram_tender_publish',{p_user_id:userId,p_chat_id:chat,p_version:d.version,p_update_id:updateId})
      if (publishError) {
        // Only expected validation messages are shown; no internal details.
        const safe=publishError.code==='P0001' ? publishError.message : 'Не удалось создать тендеры. Попробуйте позже.'
        await reply(chat,safe,keyboard([[PUBLISH_TENDER,CANCEL_TENDER]]))
        return true
      }
      const tenderIds=ids as string[]
      await reply(chat,'✅ Опубликовано тендеров: '+tenderIds.length+'.',roleKeyboard(role))
      await reply(chat,'Смотреть предложения можно в личном кабинете.',{inline_keyboard:[[{text:'Мои тендеры',url:SITE_URL+'/tenders'}]]})
      await dispatchTenderNotifications(db,tenderIds).catch(()=>console.error('telegram tender dispatch deferred to cron'))
      return true
    }
  }
  const updated=await save(step,p)
  if (updated) await prompt(db,updated,chat,reply)
  return true
}
