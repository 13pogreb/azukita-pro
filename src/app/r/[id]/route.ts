// Реферальная ссылка специалиста: /r/<id>. Запоминаем, кто пригласил, считаем переход и открываем его анкету.
// Если клиент потом впервые зарегистрируется, база запишет его как «своего клиента» (supabase/referrals.sql).
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { REF_COOKIE, REF_COOKIE_DAYS, isUuid } from '@/lib/referrals'

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) return NextResponse.redirect(new URL('/', req.url))

  // Переход для статистики в админке (supabase/referral-stats.sql). Повторные открытия тем же браузером не считаем.
  if (req.cookies.get(REF_COOKIE)?.value !== id) {
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      if (url && key) {
        const db = createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
        await db.rpc('track_referral_click', { p_specialist: id })
      }
    } catch {
      /* статистика не должна мешать переходу */
    }
  }

  const res = NextResponse.redirect(new URL(`/specialist/${id}`, req.url))
  res.cookies.set(REF_COOKIE, id, {
    path: '/',
    maxAge: REF_COOKIE_DAYS * 24 * 60 * 60,
    sameSite: 'lax',
  })
  return res
}
