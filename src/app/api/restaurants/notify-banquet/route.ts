import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'
import { escapeHtml, restaurantBotApi, restaurantBotConfigured } from '@/lib/server/restaurantBot'

// Вызывается сразу после отправки заявки на банкет: сообщает ресторану (бот ресторанов)
// и администратору сайта (основной бот), чтобы предложить гостю специалистов.
export async function POST(request: NextRequest) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ sent: false, reason: 'not_configured' })
  const body = await request.json().catch(() => null)
  const banquetId = typeof body?.banquetId === 'string' ? body.banquetId : ''
  if (!banquetId) return Response.json({ error: 'bad_request' }, { status: 400 })

  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  const db = adminDb()
  // Отмечаем заявку одной командой — так уведомление уходит ровно один раз и только автору заявки
  const { data: rows } = await db
    .from('banquet_requests')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', banquetId)
    .eq('user_id', user.id)
    .is('notified_at', null)
    .gte('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString())
    .select('*, restaurant:restaurants!inner(name, slug)')
  const b = rows?.[0] as
    | {
        restaurant_id: string
        client_name: string
        client_phone: string
        event_date: string
        guests: number
        occasion: string | null
        budget: string | null
        needs: string[]
        message: string | null
        restaurant: { name: string; slug: string }
      }
    | undefined
  if (!b) return Response.json({ sent: false, reason: 'already_sent' })

  const date = new Date(b.event_date + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
  const lines = [
    `🎉 <b>Заявка на банкет</b> — ${escapeHtml(b.restaurant.name)}`,
    `📅 ${date} · 👥 ${b.guests} гостей`,
    b.occasion ? `Повод: ${escapeHtml(b.occasion)}` : '',
    b.budget ? `Бюджет: ${escapeHtml(b.budget)}` : '',
    b.needs?.length ? `Нужны: ${escapeHtml(b.needs.join(', '))}` : '',
    b.message ? `💬 ${escapeHtml(b.message)}` : '',
  ].filter(Boolean)

  let sent = false
  if (restaurantBotConfigured()) {
    const { data: tg } = await db.from('restaurant_telegram').select('chat_id').eq('restaurant_id', b.restaurant_id).maybeSingle()
    if (tg?.chat_id) {
      try {
        await restaurantBotApi('sendMessage', {
          chat_id: tg.chat_id,
          parse_mode: 'HTML',
          text: [...lines, `👤 ${escapeHtml(b.client_name)} · 📞 ${escapeHtml(b.client_phone)}`, '', 'Все заявки — в кабинете ресторана на сайте.'].join('\n'),
        })
        sent = true
      } catch (e) {
        console.error('banquet notify restaurant', e)
      }
    }
  }

  // Администраторам сайта — через основной бот (если они его подключили)
  if (telegramConfigured()) {
    const { data: admins } = await db.from('profiles').select('id').eq('is_admin', true)
    const ids = (admins || []).map((a) => a.id)
    if (ids.length) {
      const { data: links } = await db.from('telegram_links').select('chat_id').in('user_id', ids)
      for (const l of links || []) {
        try {
          await telegramApi('sendMessage', {
            chat_id: l.chat_id,
            parse_mode: 'HTML',
            text: [...lines, '', 'Можно предложить гостю специалистов сайта. Подробности — в админке → Рестораны.'].join('\n'),
            reply_markup: {
              inline_keyboard: [[{ text: 'Открыть заявки', url: `${request.nextUrl.origin}/admin/restaurants` }]],
            },
          })
        } catch (e) {
          console.error('banquet notify admin', e)
        }
      }
    }
  }

  return Response.json({ sent })
}
