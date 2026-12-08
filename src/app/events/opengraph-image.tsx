import { ImageResponse } from 'next/og'
import { Brand, OG_COLORS, OG_FONT_FAMILY, OG_SIZE, loadOgFonts } from '@/lib/og/card'
import { EVENTS_TITLE } from '@/lib/events'

export const alt = `${EVENTS_TITLE} — Афиша Испании`
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 86px',
          background: `linear-gradient(135deg, ${OG_COLORS.bg} 45%, #2b1d04 100%)`,
          fontFamily: OG_FONT_FAMILY,
          color: OG_COLORS.amberLight,
        }}
      >
        <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: 6, color: OG_COLORS.amber }}>
          АФИША ИСПАНИИ
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ fontSize: 66, fontWeight: 300, lineHeight: 1.1 }}>{EVENTS_TITLE}</div>
          <div style={{ fontSize: 30, fontWeight: 300, color: OG_COLORS.muted }}>
            Концерты · Фестивали · Театр · Выставки · Вечеринки · Детям
          </div>
          <div style={{ fontSize: 24, fontWeight: 300, color: OG_COLORS.amber }}>
            Мадрид · Барселона · Валенсия · Аликанте · Торревьеха · Малага · Марбелья
          </div>
        </div>
        <Brand size={26} />
      </div>
    ),
    { ...size, fonts: await loadOgFonts() }
  )
}
