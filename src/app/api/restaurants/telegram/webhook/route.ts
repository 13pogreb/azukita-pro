import { timingSafeEqual } from 'crypto'
import type { NextRequest } from 'next/server'
import { adminDb } from '@/lib/server/telegram'
import { escapeHtml, restaurantBotApi, restaurantBotConfigured, restaurantWebhookSecret } from '@/lib/server/restaurantBot'

function sameSecret(given: string | null) {
  const expected = Buffer.from(restaurantWebhookSecret())
  const got = Buffer.from(given || '')
  return got.length === expected.length && timingSafeEqual(got, expected)
}

async function say(chatId: number, text: string) {
  try {
    await restaurantBotApi('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML' })
  } catch (e) {
    console.error('restaurant bot reply', e)
  }
}

// Сюда Telegram присылает сообщения боту ресторанов и нажатия кнопки «✅ Иду»
export async function POST(request: NextRequest) {
  if (!restaurantBotConfigured()) return new Response('not configured', { status: 503 })
  if (!sameSecret(request.headers.get('x-telegram-bot-api-secret-token'))) {
    return new Response('forbidden', { status: 403 })
  }
  const update = await request.json().catch(() => null)
  const db = adminDb()

  // Кнопка «✅ Иду» под вызовом: отмечаем, кто из персонала взял вызов
  const cb = update?.callback_query
  if (cb) {
    const msg = cb.message
    const who = [cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(' ') || 'Сотрудник'
    try {
      if (msg?.chat?.id && msg?.message_id && cb.data === 'ack') {
        await restaurantBotApi('editMessageText', {
          chat_id: msg.chat.id,
          message_id: msg.message_id,
          text: `${msg.text || ''}\n\n✅ Принял: ${who}`,
        })
      }
      await restaurantBotApi('answerCallbackQuery', { callback_query_id: cb.id, text: 'Отмечено' })
    } catch (e) {
      console.error('restaurant bot callback', e)
    }
    return Response.json({ ok: true })
  }

  const message = update?.message
  const chatId: number | undefined = message?.chat?.id
  if (!chatId) return Response.json({ ok: true })

  // Группа стала супергруппой — у неё новый номер, переносим привязку
  if (message.migrate_to_chat_id) {
    await db.from('restaurant_telegram').update({ chat_id: message.migrate_to_chat_id }).eq('chat_id', chatId)
    return Response.json({ ok: true })
  }

  const text: string = (message.text || '').trim()
  const isPrivate = message.chat.type === 'private'
  // В группах команда приходит как /start@имя_бота КОД
  const [cmdRaw, arg] = text.split(/\s+/)
  const cmd = (cmdRaw || '').split('@')[0]

  if (cmd === '/start') {
    if (!arg) {
      if (isPrivate) {
        await say(
          chatId,
          'Здравствуйте! Это бот AZUKITA для ресторанов. Чтобы подключить ресторан, откройте кабинет ресторана на сайте azukita.pro и нажмите «Подключить Telegram».'
        )
      }
      return Response.json({ ok: true })
    }
    const { data: row } = await db
      .from('restaurant_telegram')
      .select('restaurant_id, restaurant:restaurants!inner(name)')
      .eq('link_code', arg)
      .maybeSingle()
    if (!row) {
      await say(chatId, 'Код не подошёл. Нажмите «Подключить Telegram» в кабинете ресторана ещё раз.')
      return Response.json({ ok: true })
    }
    const title = isPrivate
      ? [message.from?.first_name, message.from?.last_name].filter(Boolean).join(' ') || 'Личный чат'
      : message.chat.title || 'Группа'
    const { error } = await db
      .from('restaurant_telegram')
      .update({ chat_id: chatId, chat_title: title, linked_at: new Date().toISOString() })
      .eq('restaurant_id', row.restaurant_id)
    const name = (row as unknown as { restaurant: { name: string } }).restaurant.name
    if (error) {
      await say(chatId, 'Не получилось подключить. Попробуйте ещё раз чуть позже.')
    } else {
      await say(
        chatId,
        `✅ Готово! Ресторан <b>${escapeHtml(name)}</b> подключён.\n\nСюда будут приходить вызовы официанта, просьбы принести счёт и заявки на банкет. Под каждым вызовом есть кнопка «✅ Иду» — нажмите её, чтобы коллеги видели, что вызов принят.\n\nОтключить: /stop`
      )
    }
    return Response.json({ ok: true })
  }

  if (cmd === '/stop') {
    const { data: rows } = await db.from('restaurant_telegram').select('restaurant_id').eq('chat_id', chatId)
    for (const r of rows || []) {
      await db
        .from('restaurant_telegram')
        .update({ chat_id: null, chat_title: null, linked_at: null })
        .eq('restaurant_id', r.restaurant_id)
    }
    await say(chatId, 'Уведомления отключены. Подключить снова можно в кабинете ресторана на сайте.')
    return Response.json({ ok: true })
  }

  if (isPrivate) {
    await say(chatId, 'Этот бот присылает вызовы со столов и заявки на банкет. Управление рестораном — в кабинете на сайте azukita.pro.')
  }
  return Response.json({ ok: true })
}
