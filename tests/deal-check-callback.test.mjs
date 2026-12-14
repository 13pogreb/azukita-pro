import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

const dataUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
const tsUrl = (path, imports = {}) => {
  let source = readFileSync(new URL(path, import.meta.url), 'utf8')
  for (const [from, to] of Object.entries(imports)) source = source.replaceAll(`'${from}'`, `'${to}'`)
  return dataUrl(stripTypeScriptTypes(source))
}
const statusUrl = tsUrl('../src/lib/requestStatus.ts')
const policyUrl = tsUrl('../src/lib/dealCheckPolicy.ts', { '@/lib/requestStatus': statusUrl })
const { isDealCheckStatus, isPossibleCommissionBypass, CONFIRMED_REQUEST_STATUSES } = await import(statusUrl)
const { closedDealButtons, parseClosedDealCallback, canAnswerClosedDeal } = await import(policyUrl)

const telegramMockUrl = dataUrl(`
export const adminDb = () => globalThis.__dealCheckMock.db
export const telegramApi = (...args) => globalThis.__dealCheckMock.telegram(...args)
`)
const { handleDealCheckCallback } = await import(tsUrl('../src/lib/server/dealCheckCallback.ts', {
  '@/lib/dealCheckPolicy': policyUrl,
  '@/lib/server/telegram': telegramMockUrl,
}))

const id = '11111111-2222-4333-8444-555555555555'
const client = 'client1'
const today = '2026-12-14'
const deal = { id, client_id: client, specialist_id: 'specialist1', event_date: '2026-12-13', status: 'cancelled', kind: 'service' }

test('confirmed statuses unchanged; cancelled/rejected eligible only for separate question', () => {
  assert.deepEqual(CONFIRMED_REQUEST_STATUSES, ['accepted', 'awaiting_payment', 'paid', 'completed'])
  for (const status of [...CONFIRMED_REQUEST_STATUSES, 'cancelled', 'rejected']) assert.equal(isDealCheckStatus(status), true)
  for (const status of ['new', 'review', 'pending', null]) assert.equal(isDealCheckStatus(status), false)
})

test('callback buttons use validated request IDs and both answers', () => {
  const buttons = closedDealButtons(id).inline_keyboard[0]
  assert.deepEqual(parseClosedDealCallback(buttons[0].callback_data), { requestId: id, happened: true })
  assert.deepEqual(parseClosedDealCallback(buttons[1].callback_data), { requestId: id, happened: false })
  assert.ok(buttons.every((b) => Buffer.byteLength(b.callback_data) <= 64))
  for (const input of ['dealcheck:y:bad', 'dealcheck:z:' + id, 'dealcheck:y:' + id + 'x', null]) assert.equal(parseClosedDealCallback(input), null)
})

test('only the linked client can answer after the event for a closed non-marketing order', () => {
  assert.equal(canAnswerClosedDeal(deal, client, today), true)
  assert.equal(canAnswerClosedDeal({ ...deal, status: 'rejected' }, client, today), true)
  for (const invalid of [{ ...deal, status: 'paid' }, { ...deal, event_date: today }, { ...deal, event_date: null }, { ...deal, kind: 'marketing' }, { ...deal, specialist_id: client }, { ...deal, client_id: 'other' }]) {
    assert.equal(canAnswerClosedDeal(invalid, client, today), false)
  }
  assert.equal(canAnswerClosedDeal(deal, 'other', today), false)
})

test('CRM flags Yes, including a later status change; No is never a bypass signal', () => {
  assert.equal(isPossibleCommissionBypass(true, 'cancelled', 'cancelled'), true)
  assert.equal(isPossibleCommissionBypass(true, 'completed', 'rejected'), true)
  assert.equal(isPossibleCommissionBypass(true, 'rejected', 'accepted'), true)
  assert.equal(isPossibleCommissionBypass(false, 'cancelled', 'cancelled'), false)
  assert.equal(isPossibleCommissionBypass(true, 'paid', 'accepted'), false)
})

function setup({ linkedUser = client, request = deal, saveError = null } = {}) {
  const writes = [], calls = []
  const db = { from(table) {
    const filters = {}
    return {
      select() { return this },
      eq(key, value) { filters[key] = value; return this },
      async maybeSingle() {
        if (table === 'telegram_links') return { data: linkedUser ? { user_id: linkedUser } : null }
        if (table === 'requests') return { data: request && request.id === filters.id && request.client_id === filters.client_id ? request : null }
        throw new Error('Unexpected read: ' + table)
      },
      async insert(row) {
        assert.equal(table, 'deal_confirmations')
        writes.push(row)
        return { error: saveError }
      },
    }
  } }
  globalThis.__dealCheckMock = { db, async telegram(method, payload) { calls.push([method, payload]) } }
  return { writes, calls }
}
const query = (answer) => ({ id: 'callback1', data: `dealcheck:${answer}:${id}`, from: { id: 123 }, message: { message_id: 1, chat: { id: 123, type: 'private' } } })

test('Telegram Yes and No write the correct answer and remove buttons', async () => {
  for (const answer of ['y', 'n']) {
    const m = setup()
    await handleDealCheckCallback(query(answer))
    assert.deepEqual(m.writes, [{ request_id: id, client_id: client, specialist_id: 'specialist1', happened: answer === 'y', amount: null, status_at_answer: 'cancelled' }])
    assert.deepEqual(m.calls.map(([method]) => method), ['answerCallbackQuery', 'editMessageReplyMarkup'])
  }
})

test('callback rejects wrong client, group chat, wrong sender, or changed status', async () => {
  for (const opts of [{ linkedUser: 'other' }, { request: { ...deal, status: 'accepted' } }, { linkedUser: null }]) {
    const m = setup(opts)
    await handleDealCheckCallback(query('y'))
    assert.equal(m.writes.length, 0)
  }
  for (const q of [{ ...query('y'), from: { id: 456 } }, { ...query('y'), message: { message_id: 1, chat: { id: 123, type: 'group' } } }]) {
    const m = setup()
    await handleDealCheckCallback(q)
    assert.equal(m.writes.length, 0)
  }
})

test('duplicate answer is not overwritten; failed write keeps the buttons', async () => {
  const dup = setup({ saveError: { code: '23505' } })
  await handleDealCheckCallback(query('y'))
  assert.ok(dup.calls.some(([method]) => method === 'editMessageReplyMarkup'))
  const failed = setup({ saveError: { code: '500' } })
  await handleDealCheckCallback(query('y'))
  assert.equal(failed.calls.some(([method]) => method === 'editMessageReplyMarkup'), false)
  assert.equal(failed.calls[0][1].show_alert, true)
})
