import Link from 'next/link'
import { Suspense } from 'react'
import { userDb } from '@/lib/server/telegram'
import RestaurantManagement from '@/components/admin/RestaurantManagement'
import RestaurantInviteForm from '@/components/admin/RestaurantInviteForm'

export default function RestaurantInvitesPage() {
  return <Suspense fallback={<main className="p-8">Проверяем права администратора…</main>}><AuthorizedRestaurantInvites /></Suspense>
}

async function AuthorizedRestaurantInvites() {
  const db = await userDb()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return <main className="p-8"><Link href="/auth?next=%2Fadmin%2Frestaurants">Войти в аккаунт администратора</Link></main>
  const { data: allowed } = await db.rpc('is_current_user_admin')
  if (allowed !== true) return <main className="p-8">Доступ запрещён.</main>
  return <><RestaurantInviteForm /><RestaurantManagement /></>
}
