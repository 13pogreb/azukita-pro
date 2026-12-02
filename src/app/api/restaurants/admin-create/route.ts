import type { NextRequest } from 'next/server'
import { adminDb, userDb } from '@/lib/server/telegram'

// Администратор добавляет ресторан: название, адрес страницы и e-mail владельца.
// Если у владельца уже есть аккаунт — ресторан сразу привязывается к нему.
// Если нет — Supabase отправляет ему письмо-приглашение (он задаёт пароль и входит).
export async function POST(request: NextRequest) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return Response.json({ error: 'На сервере не задан SUPABASE_SERVICE_ROLE_KEY' }, { status: 503 })
  }
  const supabase = await userDb()
  const { data: isAdmin } = await supabase.rpc('is_current_user_admin')
  if (isAdmin !== true) return Response.json({ error: 'Только для администратора' }, { status: 403 })

  const body = await request.json().catch(() => null)
  const name = String(body?.name || '').trim()
  const slug = String(body?.slug || '').trim().toLowerCase()
  const email = String(body?.email || '').trim().toLowerCase()
  const restaurantId = typeof body?.restaurantId === 'string' ? body.restaurantId : ''

  const db = adminDb()
  let id = restaurantId
  if (!id) {
    if (!name) return Response.json({ error: 'Укажите название ресторана' }, { status: 400 })
    if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) {
      return Response.json({ error: 'Адрес страницы: только латинские буквы, цифры и дефис, от 3 символов' }, { status: 400 })
    }
    const { data: created, error } = await db.from('restaurants').insert({ name, slug }).select('id').single()
    if (error) {
      const taken = /duplicate|unique/i.test(error.message)
      return Response.json({ error: taken ? 'Такой адрес страницы уже занят' : error.message }, { status: 400 })
    }
    id = created.id
  }

  if (!email) return Response.json({ ok: true, id, owner: 'none' })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ ok: true, id, owner: 'none', warning: 'E-mail выглядит неправильно, владелец не привязан' })
  }

  // Уже есть аккаунт с таким e-mail?
  const { data: profile } = await db.from('profiles').select('id').ilike('email', email).maybeSingle()
  let ownerId = profile?.id as string | undefined
  let owner: 'linked' | 'invited' = 'linked'
  if (!ownerId) {
    const { data: invited, error: inviteError } = await db.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${request.nextUrl.origin}/auth/update-password`,
      data: { role: 'client' },
    })
    if (inviteError || !invited?.user) {
      return Response.json({
        ok: true,
        id,
        owner: 'none',
        warning: `Ресторан создан, но письмо не отправилось: ${inviteError?.message || 'ошибка'}. Отправьте владельцу ссылку-приглашение.`,
      })
    }
    ownerId = invited.user.id
    owner = 'invited'
  }

  const { error: ownerError } = await db.from('restaurants').update({ owner_id: ownerId }).eq('id', id)
  if (ownerError) return Response.json({ ok: true, id, owner: 'none', warning: ownerError.message })
  await db.from('restaurant_invites').delete().eq('restaurant_id', id)
  return Response.json({ ok: true, id, owner })
}
