import type { NextRequest } from 'next/server'
import { adminDb, telegramApi, telegramConfigured, userDb } from '@/lib/server/telegram'
import { pushConfigured, sendPush } from '@/lib/server/push'
import { parseCategories } from '@/lib/categories'
import { formatEuro } from '@/lib/tenders'
import { fetchMemberships, isPro, isTop } from '@/lib/membership'

const FRESH_MS = 10 * 60 * 1000
const BID_COOLDOWN_MS = 15 * 60 * 1000

type Event = 'new_tender' | 'new_bid' | 'selected'
const EVENTS: Event[] = ['new_tender', 'new_bid', 'selected']

type Db = ReturnType<typeof adminDb>

const fresh = (t: string | null | undefined) => Boolean(t) && Date.now() - new Date(t as string).getTime() < FRESH_MS

function formatDate(d: string) {
  const [y, m, day] = d.split('-')
  return `${day}.${m}.${y}`
}

// Отправляет сообщения всем указанным пользователям, у кого привязан Telegram
async function sendToUsers(db: Db, userIds: string[], text: string, buttonText: string, url: string) {
  if (!userIds.length) return 0
  // Push на телефон: первая строка текста, нажатие ведёт туда же, куда кнопка в Telegram
  const pushed = await sendPush(db, userIds, { title: 'Быстрый тендер', body: text.split('\n')[0], url, tag: `tender-${url}` })
  if (!telegramConfigured()) return pushed
  const { data: links } = await db.from('telegram_links').select('user_id, chat_id').in('user_id', userIds)
  let sent = 0
  for (const link of links || []) {
    try {
      await telegramApi('sendMessage', {
        chat_id: link.chat_id,
        text,
        reply_markup: { inline_keyboard: [[{ text: buttonText, url }]] },
      })
      sent++
    } catch (e) {
      const msg = String(e)
      if (msg.includes('blocked') || msg.includes('chat not found') || msg.includes('deactivated')) {
        await db.from('telegram_links').delete().eq('user_id', link.user_id)
      }
      console.error('telegram notify-tender', e)
    }
  }
  return sent
}

// Вызывается сайтом после действий в «Быстром тендере»:
//   new_tender — клиент создал тендер → специалистам категории;
//   new_bid    — специалист прислал/обновил отклик → клиенту;
//   selected   — клиент выбрал предложение → победителю и остальным участникам.
// В сообщениях нет личных данных: только категория, город, дата и ссылка на сайт.
export async function POST(request: NextRequest) {
  if (!telegramConfigured() && !pushConfigured()) return Response.json({ sent: false, reason: 'not_configured' })

  const body = await request.json().catch(() => null)
  const tenderId = typeof body?.tenderId === 'string' ? body.tenderId : null
  const event = EVENTS.includes(body?.event) ? (body.event as Event) : null
  if (!tenderId || !event) return Response.json({ error: 'bad_request' }, { status: 400 })

  const supabase = await userDb()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })

  // От имени пользователя: база сама проверит, что он может видеть этот тендер
  const { data: tender } = await supabase
    .from('quick_tenders')
    // '*' — чтобы работало и до запуска top-pro-club.sql (тогда поля pro_only ещё нет)
    .select('*')
    .eq('id', tenderId)
    .maybeSingle<{
      id: string
      client_id: string
      category: string
      event_date: string
      location: string
      status: string
      created_at: string
      selected_at: string | null
      selected_bid_id: string | null
      pro_only?: boolean
    }>()
  if (!tender) return Response.json({ error: 'not_found' }, { status: 404 })

  const db = adminDb()
  const url = `${request.nextUrl.origin}/tenders/${tender.id}`
  const summary = `${tender.category} · ${tender.location} · ${formatDate(tender.event_date)}`

  if (event === 'new_tender') {
    if (user.id !== tender.client_id || tender.status !== 'open' || !fresh(tender.created_at)) {
      return Response.json({ sent: false, reason: 'not_fresh' })
    }
    // Отмечаем, что рассылка сделана, — второй раз она не уйдёт
    const { data: claimed } = await db
      .from('quick_tenders')
      .update({ notified_new_at: new Date().toISOString() })
      .eq('id', tender.id)
      .is('notified_new_at', null)
      .select('id')
    if (!claimed?.length) return Response.json({ sent: false, reason: 'already_sent' })

    // Закрытый проект — всем участникам PRO (любой категории)
    if (tender.pro_only) {
      const memberships = await fetchMemberships(db)
      const proIds = Object.values(memberships).filter(isPro).map((m) => m.specialist_id)
      const { data: specs } = proIds.length
        ? await db.from('profiles').select('id, is_active').eq('moderation_status', 'approved').in('id', proIds)
        : { data: [] as { id: string; is_active: boolean | null }[] }
      const ids = (specs || []).filter((p) => p.is_active !== false).map((p) => p.id as string)
      const sent = await sendToUsers(
        db,
        ids,
        `🔒 Закрытый проект AZUKITA PRO\n\n${summary}\n\nПроект видят только участники клуба. Откройте его и предложите свою цену.`,
        'Открыть проект',
        url
      )
      return Response.json({ sent: sent > 0, count: sent })
    }

    const { data: specs } = await db
      .from('profiles')
      .select('id, category, is_active')
      .eq('role', 'specialist')
      .eq('moderation_status', 'approved')
      .ilike('category', `%${tender.category}%`)
    let ids = (specs || [])
      .filter((p) => p.is_active !== false && parseCategories(p.category).includes(tender.category))
      .map((p) => p.id as string)
      .filter((id) => id !== tender.client_id)
    // Ранний доступ: первые 24 часа тендер видят только Топ и PRO (то же правило в базе).
    // Исключения: мероприятие в ближайшие 3 дня или в категории нет ни одного Топ/PRO.
    const urgent = new Date(tender.event_date).getTime() - Date.now() <= 3 * 86_400_000
    let early = false
    if (!urgent && ids.length) {
      const memberships = await fetchMemberships(db, ids)
      const topIds = ids.filter((id) => isTop(memberships[id]))
      if (topIds.length) {
        ids = topIds
        early = true
      }
    }
    const sent = await sendToUsers(
      db,
      ids,
      early
        ? `⭐ Ранний доступ Топ: новый тендер на AZUKITA PRO!\n\n${summary}\n\nОстальные специалисты увидят его через 24 часа. Откройте тендер и предложите свою цену первым.`
        : `⚡ Новый быстрый тендер на AZUKITA PRO!\n\n${summary}\n\nЕсли вы свободны в эту дату, откройте тендер и предложите свою цену.`,
      'Открыть тендер',
      url
    )
    return Response.json({ sent: sent > 0, count: sent })
  }

  if (event === 'new_bid') {
    const { data: bid } = await supabase
      .from('quick_tender_bids')
      .select('id, updated_at')
      .eq('tender_id', tender.id)
      .eq('specialist_id', user.id)
      .maybeSingle()
    if (!bid || tender.status !== 'open' || !fresh(bid.updated_at)) {
      return Response.json({ sent: false, reason: 'not_fresh' })
    }
    // Клиенту — не чаще раза в 15 минут, чтобы не засыпать сообщениями
    const cutoff = new Date(Date.now() - BID_COOLDOWN_MS).toISOString()
    const { data: claimed } = await db
      .from('quick_tenders')
      .update({ notified_bid_at: new Date().toISOString() })
      .eq('id', tender.id)
      .or(`notified_bid_at.is.null,notified_bid_at.lt."${cutoff}"`)
      .select('id')
    if (!claimed?.length) return Response.json({ sent: false, reason: 'cooldown' })

    const sent = await sendToUsers(
      db,
      [tender.client_id],
      `📨 На ваш быстрый тендер пришло новое предложение!\n\n${summary}\n\nОткройте тендер, чтобы сравнить предложения и выбрать лучшее.`,
      'Посмотреть предложения',
      url
    )
    return Response.json({ sent: sent > 0 })
  }

  // selected
  if (user.id !== tender.client_id || tender.status !== 'selected' || !fresh(tender.selected_at)) {
    return Response.json({ sent: false, reason: 'not_fresh' })
  }
  const { data: claimed } = await db
    .from('quick_tenders')
    .update({ notified_selected_at: new Date().toISOString() })
    .eq('id', tender.id)
    .is('notified_selected_at', null)
    .select('id')
  if (!claimed?.length) return Response.json({ sent: false, reason: 'already_sent' })

  const { data: bids } = await db.from('quick_tender_bids').select('specialist_id, status, price').eq('tender_id', tender.id)
  const winner = (bids || []).find((b) => b.status === 'won')
  const losers = (bids || []).filter((b) => b.status !== 'won').map((b) => b.specialist_id as string)

  let sent = 0
  if (winner) {
    sent += await sendToUsers(
      db,
      [winner.specialist_id as string],
      `🏆 Клиент выбрал ваше предложение в быстром тендере!\n\n${summary}\nСогласованная цена: ${formatEuro(Number(winner.price))}\n\nЗаявка уже в вашем кабинете и CRM. Напишите клиенту в чате, чтобы обсудить детали.`,
      'Открыть заявки',
      `${request.nextUrl.origin}/dashboard`
    )
  }
  sent += await sendToUsers(
    db,
    losers,
    `Клиент выбрал другое предложение в быстром тендере.\n\n${summary}\n\nСпасибо за отклик! Новые тендеры появятся в ленте.`,
    'Лента тендеров',
    `${request.nextUrl.origin}/tenders`
  )
  return Response.json({ sent: sent > 0, count: sent })
}
