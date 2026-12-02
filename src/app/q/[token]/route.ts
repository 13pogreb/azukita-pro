import type { NextRequest } from 'next/server'
import { adminDb } from '@/lib/server/telegram'

// Короткая ссылка из QR-кода на столе: /q/<код стола> → страница ресторана в режиме стола.
// Так QR остаются рабочими, даже если адрес страницы ресторана поменяется.
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const home = new URL('/restaurants', request.nextUrl.origin)
  if (!/^[0-9a-f]{32}$/.test(token) || !process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.redirect(home, 302)
  const { data } = await adminDb()
    .from('restaurant_tables')
    .select('restaurant:restaurants!inner(slug)')
    .eq('token', token)
    .maybeSingle()
  const slug = (data as unknown as { restaurant?: { slug: string } } | null)?.restaurant?.slug
  if (!slug) return Response.redirect(home, 302)
  return Response.redirect(new URL(`/r/${slug}?t=${token}`, request.nextUrl.origin), 302)
}
