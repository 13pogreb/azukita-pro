import type { NextRequest } from 'next/server'
import { adminDb, telegramConfigured } from '@/lib/server/telegram'
import { cronAuthorized } from '@/lib/server/events/auth'
import { dispatchTenderNotifications } from '@/lib/server/tenderNotifications'

export const maxDuration = 60

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || !telegramConfigured()) return Response.json({ error: 'not_configured' }, {status:503})
  if (!cronAuthorized(request)) return Response.json({ error: 'unauthorized' }, {status:401})
  const db = adminDb()
  let sent = 0
  try {
    for (let i=0;i<5;i++) {
      const result = await dispatchTenderNotifications(db)
      sent += result.sent
      if (result.claimed < 20) break
    }
    return Response.json({sent})
  } catch {
    return Response.json({error:'delivery_failed',sent},{status:500})
  }
}
