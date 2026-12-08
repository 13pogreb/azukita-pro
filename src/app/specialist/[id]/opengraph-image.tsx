import { ImageResponse } from 'next/og'
import { cacheLife } from 'next/cache'
import { Brand, OG_COLORS, OG_FONT_FAMILY, OG_SIZE, loadOgFonts } from '@/lib/og/card'
import { getPublicSpecialist } from '@/lib/server/publicData'
import { parseCategories } from '@/lib/categories'

export const alt = 'Специалист на AZUKITA PRO'
export const size = OG_SIZE
export const contentType = 'image/png'

// Картинка-генератор понимает только JPEG/PNG/GIF, поэтому загружаем фото заранее
// и проверяем формат. Если не подошло — рисуем первую букву имени.
async function loadAvatar(url: string | null): Promise<string | null> {
  'use cache'
  cacheLife('days')
  if (!url) return null
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/gif'].includes(type)) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 4_000_000) return null
    return `data:${type};base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await getPublicSpecialist(id)
  const s = data?.specialist
  const name = s?.full_name || 'Специалист'
  const categories = parseCategories(s?.category).join(' · ')
  const avatar = await loadAvatar(s?.avatar_url ?? null)
  const nameSize = name.length > 26 ? 52 : name.length > 16 ? 64 : 76

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 64,
          padding: '0 80px',
          background: `linear-gradient(135deg, ${OG_COLORS.bg} 50%, #2b1d04 100%)`,
          fontFamily: OG_FONT_FAMILY,
          color: OG_COLORS.amberLight,
        }}
      >
        {avatar ? (
          <img
            src={avatar}
            width={360}
            height={360}
            alt=""
            style={{ borderRadius: 999, objectFit: 'cover', border: `6px solid ${OG_COLORS.amber}` }}
          />
        ) : (
          <div
            style={{
              width: 360,
              height: 360,
              borderRadius: 999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#18181b',
              border: `6px solid ${OG_COLORS.amber}`,
              fontSize: 150,
              fontWeight: 300,
              color: OG_COLORS.amber,
            }}
          >
            {name.trim().charAt(0).toUpperCase()}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
          {categories && (
            <div
              style={{
                display: 'flex',
                fontSize: 26,
                fontWeight: 600,
                letterSpacing: 3,
                textTransform: 'uppercase',
                color: OG_COLORS.amber,
              }}
            >
              {categories}
            </div>
          )}
          <div style={{ fontSize: nameSize, fontWeight: 300, marginTop: 18, lineHeight: 1.1 }}>{name}</div>
          <div style={{ fontSize: 28, fontWeight: 300, marginTop: 22, color: OG_COLORS.muted }}>
            {s?.nationwide
              ? 'Вся Испания'
              : [(s?.work_cities || [])[0], s?.work_province, s?.work_country || 'Испания'].filter(Boolean).join(', ') || 'Испания'}
          </div>
          <div style={{ display: 'flex', marginTop: 56 }}>
            <Brand size={26} />
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: await loadOgFonts() }
  )
}
