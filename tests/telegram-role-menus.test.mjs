import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const source = readFileSync(new URL('../src/lib/telegramMenus.ts', import.meta.url), 'utf8')
const { ROLE_MENUS, resolveBotRole, roleKeyboard, menuItem } = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64'))
const profile = (role, extra = {}) => ({ role, is_active: true, is_admin: false, ...extra })
test('role menus are selected from active database profile, not message text', () => {
  for (const role of ['client','specialist','restaurant','marketer']) assert.equal(resolveBotRole(profile(role)), role)
  assert.equal(resolveBotRole(profile('client', { is_admin: true })), 'admin')
  assert.equal(resolveBotRole(profile('admin')), null)
  assert.equal(resolveBotRole(profile('restaurant', { is_active: false })), null)
  assert.equal(resolveBotRole(null), null)
})
test('administrator invite and CRM buttons are not available to other roles', () => {
  const invite = '🍽 Пригласить ресторан'
  assert.equal(menuItem('admin', invite).path, '/admin/restaurants')
  for (const role of ['client','specialist','restaurant','marketer']) {
    assert.equal(menuItem(role, invite), undefined)
    assert.equal(menuItem(role, '📊 CRM'), undefined)
  }
})
test('restaurant menu links to real restaurant-accessible pages', () => {
  const menu = ROLE_MENUS.restaurant.flat()
  assert.deepEqual(menu.map(i => i.path), [undefined,'/tenders','/dashboard/restaurant','/rooms',undefined,'/events','/dashboard','/dashboard/promotion'])
  assert.deepEqual(roleKeyboard('restaurant').keyboard.flat().map(i => i.text), menu.map(i => i.text))
})
