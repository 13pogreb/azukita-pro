import type { NextRequest } from 'next/server'
import { getAzukitaProfileId } from '@/lib/categories'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'

const WINDOW_MS = 60 * 60 * 1000
const MAX_REQUESTS_PER_HOUR = 3

// Защита от спама: не более 3 заявок с одного IP за час
const ipHits = new Map<string, number[]>()

function clientIp(request: NextRequest): string {
  const xff = request.headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first
  }
  const realIp = request.headers.get('x-real-ip')?.trim()
  if (realIp) return realIp
  return 'unknown'
}

function checkRateLimit(ip: string, now: number): boolean {
  const cutoff = now - WINDOW_MS
  // Периодически подчищаем старые записи, чтобы память не росла
  if (ipHits.size > 500) {
    for (const [key, times] of ipHits.entries()) {
      const fresh = times.filter((t) => t > cutoff)
      if (fresh.length === 0) ipHits.delete(key)
      else ipHits.set(key, fresh)
    }
  }
  const recent = (ipHits.get(ip) || []).filter((t) => t > cutoff)
  if (recent.length >= MAX_REQUESTS_PER_HOUR) {
    ipHits.set(ip, recent)
    return false
  }
  recent.push(now)
  ipHits.set(ip, recent)
  return true
}

function cleanText(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return Response.json({ error: 'Некорректные данные формы.' }, { status: 400 })
  }

  // Скрытое поле-ловушка (honeypot): боты заполняют его, люди его не видят
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return Response.json({ error: 'Заявка отклонена.' }, { status: 400 })
  }

  const eventType = cleanText(body.event_type, 80)
  const rawDate = cleanText(body.event_date, 20)
  const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null
  const city = cleanText(body.city, 120)
  const clientName = cleanText(body.client_name, 120)
  const contact = cleanText(body.contact, 120)

  // Заявка конкретному специалисту от гостя без регистрации: приходит агентству с именем специалиста
  const rawSpecialist = cleanText(body.specialist_id, 40)
  const specialistId = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(rawSpecialist) ? rawSpecialist : null
  const comment = cleanText(body.message, 1500)
  const budget = cleanText(body.budget, 80)

  if ((!eventType && !specialistId) || !city || !clientName || contact.length < 5) {
    return Response.json(
      { error: 'Заполните тип праздника, город, ваше имя и телефон или WhatsApp.' },
      { status: 400 }
    )
  }

  const now = Date.now()
  if (!checkRateLimit(clientIp(request), now)) {
    return Response.json(
      { error: 'Можно отправить не более 3 заявок в час. Напишите нам напрямую в WhatsApp: +34 641 55 12 45.' },
      { status: 429 }
    )
  }

  const azukitaId = getAzukitaProfileId()
  if (!azukitaId || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return Response.json(
      { error: 'Форма временно недоступна. Пожалуйста, напишите нам в WhatsApp: +34 641 55 12 45.' },
      { status: 503 }
    )
  }

  // Если гость авторизован на сайте — привязываем заявку к его аккаунту; для гостя оставляем client_id = null
  let clientId: string | null = null
  try {
    const supabase = await userDb()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    clientId = user?.id ?? null
  } catch {
    clientId = null
  }

  const db = adminDb()
  let specialistName = ''
  if (specialistId) {
    // Имя берём из базы, а не из формы, и только у одобренных анкет
    const { data: target } = await db
      .from('profiles')
      .select('full_name')
      .eq('id', specialistId)
      .eq('moderation_status', 'approved')
      .maybeSingle()
    if (!target) {
      return Response.json({ error: 'Специалист не найден. Обновите страницу или напишите нам в WhatsApp.' }, { status: 404 })
    }
    specialistName = target.full_name?.trim() || 'Специалист'
  }

  const kind = specialistId ? `Заявка специалисту: ${specialistName}` : 'Под ключ'
  const message = specialistId
    ? `[${kind}]${comment ? ` ${comment}` : ''}`
    : `[Под ключ] Тип праздника: ${eventType}`

  const { data: inserted, error } = await db
    .from('requests')
    .insert([
      {
        specialist_id: azukitaId,
        client_id: clientId,
        client_name: clientName,
        client_phone: contact,
        event_date: eventDate,
        city,
        ...(budget ? { budget } : {}),
        message,
        status: 'new',
      },
    ])
    .select('id')
    .single()

  if (error || !inserted) {
    console.error('turnkey-request insert error:', error)
    return Response.json(
      { error: 'Не удалось сохранить заявку. Попробуйте ещё раз или напишите в WhatsApp.' },
      { status: 500 }
    )
  }

  // Пометка «Под ключ» в админской CRM (если таблица request_crm ещё не создана — заявку не ломаем).
  // Контакт гостя дублируем в заметку: триггер zz_hide_request_phone очищает requests.client_phone при вставке.
  await db
    .from('request_crm')
    .upsert(
      {
        request_id: inserted.id,
        admin_note: `${kind} · ${clientName}: ${contact}`,
        updated_at: new Date(now).toISOString(),
      },
      { onConflict: 'request_id' }
    )
    .then(() => {})

  // Уведомление в Telegram (если бот настроен и профиль привязан)
  if (telegramConfigured()) {
    try {
      const { data: link } = await db
        .from('telegram_links')
        .select('chat_id')
        .eq('user_id', azukitaId)
        .maybeSingle()
      if (link?.chat_id) {
        await telegramApi('sendMessage', {
          chat_id: link.chat_id,
          text: `${specialistId ? `🔑 Новая заявка без регистрации на AZUKITA PRO!\n\nСпециалист: ${specialistName}` : `🔑 Новая заявка «Под ключ» на AZUKITA PRO!\n\nПраздник: ${eventType}`}\nГород: ${city}${eventDate ? `\nДата: ${eventDate}` : ''}${budget ? `\nБюджет: ${budget}` : ''}\nИмя: ${clientName}\nКонтакт: ${contact}${comment ? `\nПожелания: ${comment}` : ''}`,
          reply_markup: {
            inline_keyboard: [[{ text: 'Открыть CRM', url: `${request.nextUrl.origin}/admin/crm` }]],
          },
        })
      }
    } catch (e) {
      console.error('turnkey-request telegram error:', e)
    }
  }

  return Response.json({ ok: true, id: inserted.id })
}
