import { timingSafeEqual } from 'crypto'
import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, webhookSecret } from '@/lib/server/telegram'
import { isPointsCommand, pointsMessage } from '@/lib/server/loyaltyBot'
import { menuItem, resolveBotRole, roleKeyboard, ROLE_LABELS } from '@/lib/telegramMenus'
import { claimRestaurantInvite } from '@/lib/server/restaurantInvites'
import { SITE_URL } from '@/lib/site'
import { deliverTicketsToTelegram } from '@/lib/server/tickets'
import { handleDealCheckCallback } from '@/lib/server/dealCheckCallback'

import { handleRestaurantSubscription,handleRestaurantCallback,handleRestaurantCampaignMessage } from '@/lib/server/restaurantBot'
import { handleTelegramTender } from '@/lib/server/telegramTenderBot'

const TOKEN_TTL_MS = 60 * 60 * 1000 // ссылка для привязки действует 1 час

function sameSecret(given: string | null) {
  const expected = Buffer.from(webhookSecret())
  const got = Buffer.from(given || '')
  return got.length === expected.length && timingSafeEqual(got, expected)
}

async function reply(chatId: number, text: string, replyMarkup?: Record<string, unknown>) {
  try {
    await telegramApi('sendMessage', { chat_id: chatId, text, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) })
  } catch (e) {
    console.error('telegram reply', e)
  }
}

// Сюда Telegram присылает сообщения, которые люди пишут боту
export async function POST(request: NextRequest) {
  if (!telegramConfigured()) return new Response('not configured', { status: 503 })
  if (!sameSecret(request.headers.get('x-telegram-bot-api-secret-token'))) {
    return new Response('forbidden', { status: 403 })
  }

  const update = await request.json().catch(() => null)
  if (update?.callback_query) {
    if (await handleRestaurantCallback(update.callback_query,reply)) return Response.json({ ok: true })
    await handleDealCheckCallback(update.callback_query)
    return Response.json({ ok: true })
  }
  const message = update?.message
  const chatId: number | undefined = message?.chat?.id
  const text: string = (message?.text || '').trim()
  if (!chatId || message?.chat?.type !== 'private') return Response.json({ ok: true })

  const db = adminDb()

  // Кто привязан к этому чату
  const linkedUser = async () => {
    const { data } = await db.from('telegram_links').select('user_id').eq('chat_id', chatId).maybeSingle()
    return (data?.user_id as string | undefined) ?? null
  }

  const linkedRole = async (userId: string) => {
    const { data } = await db.from('profiles').select('role, is_active, is_admin').eq('id', userId).maybeSingle()
    return resolveBotRole(data)
  }
  const showMenu = async (userId: string) => {
    const role = await linkedRole(userId)
    if (!role) return reply(chatId, 'Ваш аккаунт недоступен. Обратитесь в поддержку.', { remove_keyboard: true })
    return reply(chatId, `Меню AZUKITA PRO · ${ROLE_LABELS[role]}`, roleKeyboard(role))
  }

  if (text.startsWith('/start')) {
    const token = text.split(/\s+/)[1]
    if (!token) {
      const userId = await linkedUser()
      if (userId) {
        await showMenu(userId)
      } else {
        await reply(
          chatId,
          'Здравствуйте! Чтобы получать уведомления и смотреть свои баллы, откройте личный кабинет на сайте AZUKITA PRO и нажмите «Подключить Telegram».'
        )
      }
      return Response.json({ ok: true })
    }

    // Restaurant invitation: the original token never goes to the website; only a private short-lived claim does.
    if (token.startsWith('sub_')) {
      await handleRestaurantSubscription(db,chatId,token.slice(4),reply)
      return Response.json({ok:true})
    }
    if (token.startsWith('r_')) {
      try {
        const url = await claimRestaurantInvite(token.slice(2), chatId)
        if (url) await reply(chatId, '🍽 Приглашение ресторана. Откройте приватную ссылку, войдите в свой аккаунт и подтвердите привязку. Ссылка действует 1 час.', { inline_keyboard: [[{ text: 'Подключить ресторан', url }]] })
        else await reply(chatId, 'Приглашение недействительно, истекло или уже использовано. Попросите администратора создать новое.')
      } catch (e) {
        console.error('restaurant invite claim', e)
        await reply(chatId, 'Не удалось открыть приглашение. Попробуйте позже.')
      }
      return Response.json({ ok: true })
    }

    // Билет AZUKITA Tickets: /start tk_<секрет заказа>
    if (token.startsWith('tk_')) {
      const orderToken = token.slice(3)
      if (/^[A-Za-z0-9_-]{20,64}$/.test(orderToken)) {
        await deliverTicketsToTelegram(orderToken, chatId).catch((e) => console.error('telegram tickets', e))
      }
      return Response.json({ ok: true })
    }

    const { data: row } = await db
      .from('telegram_link_tokens')
      .select('user_id, created_at')
      .eq('token', token)
      .maybeSingle()

    if (!row || Date.now() - new Date(row.created_at).getTime() > TOKEN_TTL_MS) {
      await reply(chatId, 'Ссылка устарела. Нажмите «Подключить Telegram» в личном кабинете на сайте ещё раз.')
      return Response.json({ ok: true })
    }

    // Один Telegram — один аккаунт на сайте: убираем старые привязки этого чата
    await db.from('telegram_links').delete().eq('chat_id', chatId)
    const { error } = await db
      .from('telegram_links')
      .upsert({ user_id: row.user_id, chat_id: chatId, last_notified_at: null }, { onConflict: 'user_id' })
    await db.from('telegram_link_tokens').delete().eq('user_id', row.user_id)

    if (error) {
      console.error('telegram link save', error)
      await reply(chatId, 'Не получилось подключить уведомления. Попробуйте ещё раз чуть позже.')
    } else {
      await reply(chatId, '✅ Telegram подключён. Чтобы отключить уведомления, отправьте /stop.')
      await showMenu(row.user_id)
    }
    return Response.json({ ok: true })
  }

  if (text.startsWith('/stop')) {
    await db.from('restaurant_subscriptions').update({active:false,unsubscribed_at:new Date().toISOString()}).eq('chat_id',chatId).eq('active',true)
    await db.from('telegram_links').delete().eq('chat_id', chatId)
    await reply(chatId, 'Уведомления отключены. Включить их снова можно в личном кабинете на сайте.', {
      remove_keyboard: true,
    })
    return Response.json({ ok: true })
  }

  const userId = await linkedUser()
  if (!userId) {
    await reply(chatId, 'Подключите Telegram в личном кабинете AZUKITA PRO или откройте приглашение ресторана от администратора.', { remove_keyboard: true })
    return Response.json({ ok: true })
  }
  const role = await linkedRole(userId)
  if (!role) {
    await reply(chatId, 'Ваш аккаунт недоступен. Обратитесь в поддержку.', { remove_keyboard: true })
    return Response.json({ ok: true })
  }
  if (role==='restaurant' && Number.isSafeInteger(update.update_id)) {
    try { if(await handleRestaurantCampaignMessage(db,userId,chatId,message,update.update_id,reply)) return Response.json({ok:true}) } catch(e) { console.error('restaurant bot',e instanceof Error?e.message:'error'); if(text==='📣 Рассылка') {await reply(chatId,'Рассылки временно недоступны.');return Response.json({ok:true})} }
  }
  if (Number.isSafeInteger(update.update_id)) {
    try {
      if (await handleTelegramTender(db, userId, role, chatId, text, update.update_id, reply)) return Response.json({ ok: true })
    } catch (e) {
      console.error('telegram tender flow failed', e instanceof Error ? e.message : 'database error')
      await reply(chatId, 'Не удалось обработать тендер. Нажмите «Создать тендер», чтобы продолжить.')
      return Response.json({ ok: true })
    }
  }
  const item = menuItem(role, text)
  if (item?.path) {
    await reply(chatId, item.text, { inline_keyboard: [[{ text: 'Открыть на сайте', url: SITE_URL + item.path }]] })
  } else if (isPointsCommand(text) && (role === 'client' || role === 'specialist' || role === 'marketer')) {
    await reply(chatId, await pointsMessage(db, userId), roleKeyboard(role))
  } else {
    await showMenu(userId)
  }
  return Response.json({ ok: true })
}
