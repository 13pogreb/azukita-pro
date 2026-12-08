import { ImageResponse } from 'next/og'
import { Brand, OG_COLORS, OG_FONT_FAMILY, OG_SIZE, loadOgFonts } from '@/lib/og/card'

export const alt = 'AZUKITA PRO — ведущие, DJ и ивент-специалисты по всей Испании'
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
          justifyContent: 'center',
          padding: '0 90px',
          background: `linear-gradient(135deg, ${OG_COLORS.bg} 50%, #2b1d04 100%)`,
          fontFamily: OG_FONT_FAMILY,
          color: OG_COLORS.amberLight,
        }}
      >
        <Brand size={30} />
        <div style={{ fontSize: 62, fontWeight: 300, marginTop: 36, lineHeight: 1.15 }}>
          {'Ивент-специалисты по\u00a0всей\u00a0Испании'}
        </div>
        <div style={{ fontSize: 28, fontWeight: 300, marginTop: 28, color: OG_COLORS.muted }}>
          Мадрид · Барселона · Валенсия · Аликанте · Малага · Марбелья
        </div>
      </div>
    ),
    { ...size, fonts: await loadOgFonts() }
  )
}
