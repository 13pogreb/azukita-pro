import { calculate, configured, money, origin, ownerAllowed, purpose } from '@/lib/server/owner-pay'
import { stripeSession } from '@/lib/server/stripe'

const headers = { 'Cache-Control': 'private, no-store' }
function json(data: unknown, status = 200) { return Response.json(data, { status, headers }) }
type Session = Awaited<ReturnType<typeof stripeSession>> & { created: number; expires_at: number }
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

export async function GET(request: Request) {
  if (!await ownerAllowed()) return json({ error: 'Нет доступа' }, 403)
  if (!configured()) return json({ error: 'AZUKITA PAY не активирован' }, 503)
  const cursor = new URL(request.url).searchParams.get('cursor')
  if (cursor && !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(cursor)) return json({ error: 'Неверный курсор' }, 400)
  try {
    const query = new URLSearchParams({ limit: '100' })
    if (cursor) query.set('starting_after', cursor)
    const page = await stripeSession('?' + query.toString()) as unknown as { data: Session[]; has_more: boolean }
    const items = page.data.filter(s => s.metadata?.purpose === purpose && s.metadata?.owner_id === process.env.AZUKITA_PAY_OWNER_ID).map(s => ({
      id: s.id, concept: s.metadata?.concept, base: Number(s.metadata?.base_cents), vat: Number(s.metadata?.vat_cents),
      rate: Number(s.metadata?.vat_rate), total: s.amount_total, created: s.created, expires: s.expires_at,
      status: s.payment_status === 'paid' ? 'paid' : s.status === 'expired' ? 'expired' : s.status === 'complete' ? 'processing' : 'open',
      url: s.status === 'open' && s.payment_status !== 'paid' ? s.url : null
    }))
    return json({ items, next: page.has_more ? page.data.at(-1)?.id || null : null })
  } catch { return json({ error: 'Не удалось получить платежи Stripe' }, 502) }
}

export async function POST(request: Request) {
  if (!await ownerAllowed()) return json({ error: 'Нет доступа' }, 403)
  if (!configured()) return json({ error: 'AZUKITA PAY не активирован' }, 503)
  if (request.headers.get('origin') !== origin()) return json({ error: 'Недопустимый источник запроса' }, 403)
  const body = await request.json().catch(() => null)
  const concept = typeof body?.concept === 'string' ? body.concept.trim() : ''
  const a = calculate(body?.base, body?.rate)
  if (!concept || concept.length > 200 || !a || !uuid.test(body?.id || '') || body?.confirmed !== true)
    return json({ error: 'Проверьте назначение, сумму, ставку IVA и подтверждение' }, 400)
  try {
    const description = 'Base imponible: EUR ' + money(a.cents) + ' | IVA ' + a.rate + '%: EUR ' + money(a.vat) + ' | Total: EUR ' + money(a.total)
    const params = new URLSearchParams({
      mode: 'payment',
      'line_items[0][price_data][currency]': 'eur',
      'line_items[0][price_data][unit_amount]': String(a.total),
      'line_items[0][price_data][product_data][name]': concept,
      'line_items[0][price_data][product_data][description]': description,
      'line_items[0][quantity]': '1',
      'adaptive_pricing[enabled]': 'false',
      'automatic_tax[enabled]': 'false',
      'metadata[purpose]': purpose,
      'metadata[owner_id]': process.env.AZUKITA_PAY_OWNER_ID!,
      'metadata[concept]': concept,
      'metadata[base_cents]': String(a.cents),
      'metadata[vat_cents]': String(a.vat),
      'metadata[vat_rate]': String(a.rate),
      client_reference_id: body.id,
      success_url: origin() + '/pay/result',
      cancel_url: origin() + '/pay/result?cancelled=1',
    })
    const s = await stripeSession('', params, 'owner-pay-' + body.id)
    if (!s.url || s.status !== 'open') return json({ error: 'Ссылка больше недоступна. Проверьте историю.' }, 409)
    return json({ url: s.url })
  } catch { return json({ error: 'Ошибка Stripe. Повторите с теми же параметрами.' }, 502) }
}

export async function DELETE(request: Request) {
  if (!await ownerAllowed()) return json({ error: 'Нет доступа' }, 403)
  if (!configured()) return json({ error: 'AZUKITA PAY не активирован' }, 503)
  if (request.headers.get('origin') !== origin()) return json({ error: 'Недопустимый источник запроса' }, 403)
  const body = await request.json().catch(() => null)
  const id = body?.id
  const mode = process.env.VERCEL_ENV === 'production' ? 'live' : 'test'
  if (typeof id !== 'string' || !new RegExp('^cs_' + mode + '_[a-zA-Z0-9]+$').test(id)) return json({ error: 'Неверная ссылка' }, 400)
  try {
    const s = await stripeSession('/' + id)
    if (s.metadata?.purpose !== purpose || s.metadata?.owner_id !== process.env.AZUKITA_PAY_OWNER_ID) return json({ error: 'Ссылка не найдена' }, 404)
    if (s.status === 'expired' && s.payment_status === 'unpaid') return json({ ok: true })
    if (s.status !== 'open' || s.payment_status !== 'unpaid') return json({ error: 'Платёж уже завершён или обрабатывается' }, 409)
    const expired = await stripeSession('/' + id + '/expire', new URLSearchParams())
    if (expired.status !== 'expired') return json({ error: 'Не удалось отменить ссылку' }, 502)
    return json({ ok: true })
  } catch { return json({ error: 'Не удалось отменить ссылку. Обновите историю и проверьте статус.' }, 502) }
}
