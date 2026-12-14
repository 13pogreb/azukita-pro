import { timingSafeEqual } from 'crypto'
import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, webhookSecret } from '@/lib/server/telegram'
import { MAIN_KEYBOARD, isPointsCommand, pointsMessage } from '@/lib/server/loyaltyBot'
import { deliverTicketsToTelegram } from '@/lib/server/tickets'
import { handleDealCheckCallback } from '@/lib/server/dealCheckCallback'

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

  if (text.startsWith('/start')) {
    const token = text.split(/\s+/)[1]
    if (!token) {
      const userId = await linkedUser()
      if (userId) {
        await reply(chatId, 'Здравствуйте! Уведомления подключены. Нажмите «💎 Мои баллы», чтобы посмотреть свои баллы.', MAIN_KEYBOARD)
      } else {
        await reply(
          chatId,
          'Здравствуйте! Чтобы получать уведомления и смотреть свои баллы, откройте личный кабинет на сайте AZUKITA PRO и нажмите «Подключить Telegram».'
        )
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
      await reply(
        chatId,
        '✅ Готово! Теперь сюда будут приходить уведомления, когда вам напишут на сайте AZUKITA PRO. Сам текст сообщений мы не пересылаем.\n\n💎 Кнопка «Мои баллы» внизу покажет ваши баллы программы лояльности.\n\nЧтобы отключить уведомления, отправьте /stop.',
        MAIN_KEYBOARD
      )
    }
    return Response.json({ ok: true })
  }

  if (text.startsWith('/stop')) {
    await db.from('telegram_links').delete().eq('chat_id', chatId)
    await reply(chatId, 'Уведомления отключены. Включить их снова можно в личном кабинете на сайте.', {
      remove_keyboard: true,
    })
    return Response.json({ ok: true })
  }

  if (isPointsCommand(text)) {
    const userId = await linkedUser()
    if (!userId) {
      await reply(
        chatId,
        'Чтобы видеть свои баллы, сначала подключите Telegram: личный кабинет на сайте AZUKITA PRO → «Подключить Telegram».'
      )
      return Response.json({ ok: true })
    }
    await reply(chatId, await pointsMessage(db, userId), MAIN_KEYBOARD)
    return Response.json({ ok: true })
  }

  const userId = await linkedUser()
  await reply(
    chatId,
    'Этот бот присылает уведомления о новых сообщениях на сайте AZUKITA PRO и показывает ваши баллы (кнопка «💎 Мои баллы»). Отвечать можно в личном кабинете на сайте.',
    userId ? MAIN_KEYBOARD : undefined
  )
  return Response.json({ ok: true })
}
