import { canAnswerClosedDeal, parseClosedDealCallback } from '@/lib/dealCheckPolicy'
import { adminDb, telegramApi } from '@/lib/server/telegram'

type CallbackQuery = {
  id?: string
  data?: string
  from?: { id?: number }
  message?: { message_id?: number; chat?: { id?: number; type?: string } }
}

// Called only after the existing Telegram webhook secret has been verified.
export async function handleDealCheckCallback(query: CallbackQuery) {
  if (!query.id) return
  const respond = async (text: string, alert = false) => {
    await telegramApi('answerCallbackQuery', { callback_query_id: query.id, text, show_alert: alert }).catch(() => {})
  }
  const parsed = parseClosedDealCallback(query.data)
  const chatId = query.message?.chat?.id
  const messageId = query.message?.message_id
  if (!parsed || !chatId || !messageId || query.message?.chat?.type !== 'private' || query.from?.id !== chatId) {
    await respond('Эта кнопка недоступна.', true)
    return
  }
  const db = adminDb()
  try {
    // Bind the reply to the current linked site account, not to an ID from callback_data.
    const { data: link, error: linkError } = await db.from('telegram_links').select('user_id').eq('chat_id', chatId).maybeSingle()
    if (linkError) throw linkError
    if (!link?.user_id) {
      await respond('Сначала подключите Telegram в личном кабинете AZUKITA.', true)
      return
    }
    const { data: deal, error: dealError } = await db.from('requests')
      .select('id, client_id, specialist_id, status, event_date, kind')
      .eq('id', parsed.requestId).eq('client_id', link.user_id).maybeSingle()
    if (dealError) throw dealError
    const today = new Date().toISOString().slice(0, 10)
    if (!deal || !canAnswerClosedDeal(deal, link.user_id, today)) {
      await respond('Заявка недоступна или её статус изменился. Проверьте личный кабинет.', true)
      return
    }

    // One row per request: preserve an earlier web/Telegram answer, including amount and review.
    // The existing primary key makes repeated or simultaneous button presses idempotent.
    const { error: saveError } = await db.from('deal_confirmations').insert({
      request_id: deal.id,
      client_id: deal.client_id,
      specialist_id: deal.specialist_id,
      happened: parsed.happened,
      amount: null,
      status_at_answer: deal.status,
    })
    if (saveError && saveError.code !== '23505') throw saveError
    await respond(saveError ? 'Ответ уже был сохранён.' : 'Спасибо! Ответ сохранён.')
    // Remove buttons only after a successful insert or an existing answer.
    await telegramApi('editMessageReplyMarkup', {
      chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] },
    }).catch(() => {})
  } catch (e) {
    console.error('deal check callback failed', e)
    await respond('Не получилось сохранить ответ. Попробуйте ещё раз.', true)
  }
}
