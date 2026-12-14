import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

// Import two dependency-free TypeScript modules without relying on the Next.js loader or package module format.
const loadTs = async (path) => {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const js = stripTypeScriptTypes(source)
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
}
const { alreadyReminded, itemRecipients, recipientReminderKey, sendAndRecord } = await loadTs('../src/lib/server/roomReminderPolicy.ts')
const { CONFIRMED_REQUEST_STATUSES, isConfirmedRequestStatus } = await loadTs('../src/lib/requestStatus.ts')

const members = [
  { room_id: 'room', user_id: 'owner', role: 'owner' },
  { room_id: 'room', user_id: 'client', role: 'client' },
  { room_id: 'room', user_id: 'photographer', role: 'specialist' },
  { room_id: 'room', user_id: 'dj', role: 'specialist' },
  { room_id: 'other', user_id: 'other', role: 'specialist' },
]
const item = {
  id: 'item', room_id: 'room', title: 'Contract', due_date: '2026-12-15',
  assignee_id: 'photographer', client_ok_at: null, spec_ok_at: null, spec_ok_by: null,
}
const sorted = (values) => [...values].sort()

test('deadline: only unconfirmed client and assigned specialist', () => {
  assert.deepEqual(sorted(itemRecipients(item, members, false)), ['client', 'photographer'])
  assert.deepEqual(itemRecipients({ ...item, client_ok_at: 'yes' }, members, false), ['photographer'])
  assert.deepEqual(itemRecipients({ ...item, spec_ok_at: 'yes' }, members, false), ['client'])
  assert.deepEqual(itemRecipients({ ...item, client_ok_at: 'yes', spec_ok_at: 'yes' }, members, false), [])
})

test('overdue: add owner, exclude already confirmed parties and unrelated specialists', () => {
  assert.deepEqual(sorted(itemRecipients(item, members, true)), ['client', 'owner', 'photographer'])
  assert.deepEqual(sorted(itemRecipients({ ...item, client_ok_at: 'yes' }, members, true)), ['owner', 'photographer'])
  assert.deepEqual(sorted(itemRecipients({ ...item, spec_ok_at: 'yes', spec_ok_by: 'photographer' }, members, true)), ['client', 'owner'])
  assert.deepEqual(itemRecipients({ ...item, assignee_id: 'owner', spec_ok_at: 'yes', spec_ok_by: 'owner' }, members, true), ['client'])
  assert.deepEqual(itemRecipients({ ...item, client_ok_at: 'yes', spec_ok_at: 'yes' }, members, true), [])
})

test('missing or nonmember assignee is never replaced with the whole team', () => {
  assert.deepEqual(itemRecipients({ ...item, assignee_id: null }, members, false), ['client'])
  assert.deepEqual(itemRecipients({ ...item, assignee_id: 'other' }, members, false), ['client'])
  assert.deepEqual(sorted(itemRecipients({ ...item, assignee_id: null }, members, true)), ['client', 'owner'])
})

test('delivery keys are independent per recipient; old room-wide keys are respected', () => {
  const key = 'due:item:2026-12-15'
  const sent = new Set(['room|' + recipientReminderKey(key, 'client')])
  assert.equal(alreadyReminded(sent, 'room', key, 'client'), true)
  assert.equal(alreadyReminded(sent, 'room', key, 'photographer'), false)
  assert.equal(alreadyReminded(sent, 'other', key, 'client'), false)
  sent.add('room|' + key)
  assert.equal(alreadyReminded(sent, 'room', key, 'photographer'), true)
  assert.ok(recipientReminderKey('event:2026-12-15:1', 'client').startsWith('event:'))
})

test('failed Telegram send is not recorded; successful send records afterwards', async () => {
  const calls = []
  await assert.rejects(sendAndRecord(async () => { calls.push('send'); throw new Error('offline') }, async () => { calls.push('record') }))
  assert.deepEqual(calls, ['send'])
  await sendAndRecord(async () => { calls.push('send') }, async () => { calls.push('record') })
  assert.deepEqual(calls, ['send', 'send', 'record'])
  await assert.rejects(sendAndRecord(async () => {}, async () => { throw new Error('write failed') }))
})

test('only site-confirmed order statuses are eligible', () => {
  assert.deepEqual(CONFIRMED_REQUEST_STATUSES, ['accepted', 'awaiting_payment', 'paid', 'completed'])
  for (const value of CONFIRMED_REQUEST_STATUSES) assert.equal(isConfirmedRequestStatus(value), true)
  for (const value of ['new', 'review', 'pending', 'cancelled', 'rejected', 'unknown', '', null, undefined]) {
    assert.equal(isConfirmedRequestStatus(value), false)
  }
})
