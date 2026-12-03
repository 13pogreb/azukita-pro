// Реферальная ссылка специалиста: /r/<id>. Запоминаем, кто пригласил, и открываем его анкету.
// Если клиент потом впервые зарегистрируется, база запишет его как «своего клиента» (supabase/referrals.sql).
import { NextResponse, type NextRequest } from 'next/server'
import { REF_COOKIE, REF_COOKIE_DAYS, isUuid } from '@/lib/referrals'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) return NextResponse.redirect(new URL('/', req.url))
  const res = NextResponse.redirect(new URL(`/specialist/${id}`, req.url))
  res.cookies.set(REF_COOKIE, id, {
    path: '/',
    maxAge: REF_COOKIE_DAYS * 24 * 60 * 60,
    sameSite: 'lax',
  })
  return res
}
