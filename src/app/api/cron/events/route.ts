import { connection, type NextRequest } from 'next/server'
import { revalidateTag } from 'next/cache'
import { adminDb, cronAuthorized } from '@/lib/server/events/auth'
import { archiveAndCleanup, runImport } from '@/lib/server/events/importer'
import { processPublishQueue } from '@/lib/server/events/telegram'
import { runTicketsDaily } from '@/lib/server/tickets'

// Афиша «Давай сходим?»: фоновая задача раз в сутки (Vercel Cron, см. vercel.json).
//   1) импорт из включённых источников (только черновики — без одобрения на сайте не видны);
//   2) архив прошедших мероприятий и уборка старых черновиков;
//   3) очередь публикаций в Telegram (с лимитом постов в сутки).
// Доступ только с секретом CRON_SECRET (Vercel присылает его сам).
export const maxDuration = 60

export async function GET(request: NextRequest) {
  await connection()
  if (!process.env.CRON_SECRET) return Response.json({ error: 'cron_secret_missing' }, { status: 503 })
  if (!cronAuthorized(request)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ error: 'not_configured' }, { status: 503 })

  const db = adminDb()
  // Билеты: решения по порогу «от N гостей» и напоминания в Telegram (идут первыми — это деньги гостей)
  const tickets = await runTicketsDaily().catch(() => null)
  const imported = await runImport(db, { trigger: 'cron' }).catch((e) => ({ ok: false, reason: String(e).slice(0, 200), results: [] }))
  const cleanup = await archiveAndCleanup(db).catch(() => null)
  const queue = await processPublishQueue(db, 10).catch(() => null)
  if (cleanup?.archived) revalidateTag('events', 'max')
  return Response.json({
    import: { ok: imported.ok, reason: imported.reason, sources: imported.results.length, created: imported.results.reduce((s, r) => s + r.created, 0) },
    cleanup,
    queue,
    tickets,
  })
}
