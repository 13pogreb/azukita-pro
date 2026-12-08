import { connection, type NextRequest } from 'next/server'
import { adminDb, requireAdmin } from '@/lib/server/events/auth'
import { runImport } from '@/lib/server/events/importer'

// Кнопка «Запустить поиск» в админке. Найденное сохраняется черновиками.
export const maxDuration = 60

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  await connection()
  const auth = await requireAdmin()
  if (auth instanceof Response) return auth
  const body = await request.json().catch(() => ({}))
  const sourceId = typeof body?.sourceId === 'string' && UUID_RE.test(body.sourceId) ? body.sourceId : undefined
  const result = await runImport(adminDb(), { trigger: 'manual', sourceId })
  return Response.json(result)
}
