import { adminDb, telegramApi } from '@/lib/server/telegram'
import { cityMatches, tenderNotification } from '@/lib/telegramTenderFlow'
import { parseCategories } from '@/lib/categories'
import { SITE_URL } from '@/lib/site'

type Db = ReturnType<typeof adminDb>
type Delivery = {
  event_key: string; tender_id: string; recipient_id: string; kind: 'new_tender' | 'new_bid'
  lease_until: string; bid_id: string | null
}

async function deliver(db: Db, row: Delivery) {
  const update = async (values: Record<string, unknown>) => {
    const { error } = await db.from('telegram_tender_deliveries').update(values)
      .eq('event_key', row.event_key).eq('lease_until', row.lease_until)
    if (error) throw error
  }
  const suppress = () => update({ suppressed_at: new Date().toISOString() })
  const [t, l, p] = await Promise.all([
    db.from('quick_tenders').select('id,client_id,category,location,event_date,budget,status,expires_at').eq('id',row.tender_id).maybeSingle(),
    db.from('telegram_links').select('chat_id').eq('user_id',row.recipient_id).maybeSingle(),
    db.from('profiles').select('role,moderation_status,is_active,category,work_cities,location').eq('id',row.recipient_id).maybeSingle(),
  ])
  if (t.error || l.error || p.error) throw t.error || l.error || p.error
  const tender = t.data
  const profile = p.data
  if (!tender || !l.data || !profile || profile.is_active === false) { await suppress(); return false }
  if (row.kind === 'new_tender') {
    if (tender.status !== 'open' || Date.parse(tender.expires_at) <= Date.now() ||
        profile.role !== 'specialist' || profile.moderation_status !== 'approved' ||
        !parseCategories(profile.category).includes(tender.category) ||
        !cityMatches(tender.location, profile.work_cities, profile.location)) {
      await suppress(); return false
    }
  } else {
    if (tender.client_id !== row.recipient_id) { await suppress(); return false }
    // Never reveal the identity, even after selection, in Telegram.
    const { data: bid, error } = await db.from('quick_tender_bids').select('id').eq('id',row.bid_id || '').eq('tender_id',tender.id).maybeSingle()
    if (error) throw error
    if (!bid) { await suppress(); return false }
  }
  await telegramApi('sendMessage', { chat_id: l.data.chat_id, ...tenderNotification(row.kind,tender,SITE_URL,tender.id) })
  // A Telegram failure leaves the row pending until the lease expires.
  await update({ sent_at: new Date().toISOString() })
  return true
}

export async function dispatchTenderNotifications(db: Db, tenderIds: string[] | null = null) {
  const { data, error } = await db.rpc('telegram_tender_claim_deliveries', { p_tender_ids: tenderIds, p_limit: 20 })
  if (error) throw error
  const rows = (data || []) as Delivery[]
  let sent = 0
  for (let i=0; i<rows.length; i+=5) {
    const results = await Promise.all(rows.slice(i,i+5).map(row => deliver(db,row).catch((e) => {
      // Do not log recipient data or message contents. Retry via the next cron.
      console.error('telegram tender delivery failed', row.kind, String(e instanceof Error ? e.message : 'database error').slice(0,200))
      return false
    })))
    sent += results.filter(Boolean).length
  }
  return { sent, claimed: rows.length }
}
