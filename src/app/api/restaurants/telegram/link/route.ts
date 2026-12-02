import type { NextRequest } from 'next/server'
import { adminDb, userDb } from '@/lib/server/telegram'
import { ensureRestaurantWebhook, restaurantBotConfigured, restaurantBotUsername } from '@/lib/server/restaurantBot'

// Даёт ссылку, по которой бот ресторанов добавляется в группу персонала (или в личный чат).
// В ссылке — секретный код этого ресторана, по нему бот понимает, какой ресторан подключается.
export async function POST(request: NextRequest) {
  if (!restaurantBotConfigured()) return Response.json({ available: false })
  const body = await request.json().catch(() => null)
  const restaurantId = typeof body?.restaurantId === 'string' ? body.restaurantId : ''
  if (!restaurantId) return Response.json({ error: 'bad_request' }, { status: 400 })

  const supabase = await userDb()
  const { data: canManage } = await supabase.rpc('can_manage_restaurant', { p_restaurant_id: restaurantId })
  if (canManage !== true) return Response.json({ error: 'forbidden' }, { status: 403 })

  const { data: tg } = await adminDb()
    .from('restaurant_telegram')
    .select('link_code')
    .eq('restaurant_id', restaurantId)
    .maybeSingle()
  if (!tg) return Response.json({ error: 'not_found' }, { status: 404 })

  try {
    await ensureRestaurantWebhook(request.nextUrl.origin)
    const bot = await restaurantBotUsername()
    return Response.json({
      available: true,
      groupUrl: `https://t.me/${bot}?startgroup=${tg.link_code}`,
      privateUrl: `https://t.me/${bot}?start=${tg.link_code}`,
      bot,
    })
  } catch (e) {
    console.error('restaurant tg link', e)
    return Response.json({ available: false, error: 'telegram_failed' }, { status: 502 })
  }
}
