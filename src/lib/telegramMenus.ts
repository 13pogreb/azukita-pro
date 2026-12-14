export type BotRole = 'client' | 'specialist' | 'restaurant' | 'admin' | 'marketer'
type MenuItem = { text: string; path?: string }
const cabinet = { text: '👤 Личный кабинет', path: '/dashboard' }
const rooms = { text: '📋 Комнаты праздников', path: '/rooms' }
const events = { text: '🎟 Афиша', path: '/events' }
const points = { text: '💎 Мои баллы' }
export const ROLE_MENUS: Record<BotRole, MenuItem[][]> = {
  client: [[{ text: '⚡ Создать тендер' }, { text: '📋 Мои тендеры', path: '/tenders' }], [cabinet, points], [rooms, events], [{ text: '🎫 Билеты', path: '/tickets' }, { text: '🎉 Планер', path: '/planner' }], [{text:'🍽 Тендеры на зал',path:'/venue-tenders'}]],
  specialist: [[{ text: '⚡ Доступные тендеры', path: '/tenders?view=feed' }], [{ text: '📥 Мои заявки', path: '/dashboard?tab=requests' }, rooms], [{ text: '👑 PRO-клуб', path: '/dashboard/pro' }, { text: '📣 Продвижение', path: '/dashboard/promotion' }], [cabinet, points]],
  restaurant: [[{ text: '⚡ Создать тендер' }, { text: '📋 Мои тендеры', path: '/tenders' }], [{ text: '🍽 Кабинет ресторана', path: '/dashboard/restaurant' }, rooms], [{ text: '📣 Рассылка' }, events], [{text:'📥 Мои заявки',path:'/dashboard'},{ text: '📣 Продвижение', path: '/dashboard/promotion' }]],
  admin: [[{ text: '⚙️ Админка', path: '/admin' }, { text: '📊 CRM', path: '/admin/crm' }], [{ text: '🍽 Пригласить ресторан', path: '/admin/restaurants' }, { text: '🎟 Управление афишей', path: '/admin/events' }], [{ text: '🎫 Управление билетами', path: '/admin/tickets' }, cabinet]],
  marketer: [[cabinet, { text: '📥 Мои заявки', path: '/dashboard?tab=requests' }], [points, events]],
}
export const ROLE_LABELS: Record<BotRole,string> = { client: 'Клиент', specialist: 'Специалист', restaurant: 'Ресторан', admin: 'Администратор', marketer: 'Реклама и продвижение' }
export function resolveBotRole(profile: {role: string | null; is_admin: boolean | null; is_active: boolean | null} | null): BotRole | null {
  if (!profile || profile.is_active !== true) return null
  if (profile.is_admin === true) return 'admin'
  if (profile.role === 'client' || profile.role === 'specialist' || profile.role === 'restaurant' || profile.role === 'marketer') return profile.role
  return null
}
export function roleKeyboard(role: BotRole) {
  return { keyboard: ROLE_MENUS[role].map(row => row.map(({text}) => ({text}))), resize_keyboard: true, is_persistent: true }
}
export const menuItem = (role: BotRole, text: string) => ROLE_MENUS[role].flat().find(item => item.text === text)
