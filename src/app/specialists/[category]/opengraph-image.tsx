import { ImageResponse } from 'next/og'
import { Brand, OG_COLORS, OG_FONT_FAMILY, OG_SIZE, loadOgFonts } from '@/lib/og/card'
import { categoryBySlug } from '@/lib/categories'

export const alt = 'Категория специалистов в Испании — AZUKITA PRO'
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params
  const cat = categoryBySlug(category)
  const heading = cat ? `${cat.plural} в Испании` : 'Ивент-специалисты в Испании'
  const fontSize = heading.length > 42 ? 46 : heading.length > 28 ? 54 : 62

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
        <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: 5, color: OG_COLORS.amber }}>
          КАТАЛОГ ПО ВСЕЙ ИСПАНИИ
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ fontSize, fontWeight: 300, lineHeight: 1.12 }}>{heading}</div>
          <div style={{ fontSize: 26, fontWeight: 300, color: OG_COLORS.muted }}>
            Мадрид · Барселона · Валенсия · Аликанте · Малага · Марбелья
          </div>
        </div>
        <Brand size={26} />
      </div>
    ),
    { ...size, fonts: await loadOgFonts() }
  )
}
