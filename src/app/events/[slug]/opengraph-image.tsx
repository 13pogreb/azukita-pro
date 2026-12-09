import { ImageResponse } from 'next/og'
import { Brand, OG_COLORS, OG_FONT_FAMILY, OG_SIZE, loadOgFonts } from '@/lib/og/card'
import { getPublicEvent } from '@/lib/server/events/publicEvents'
import { EVENTS_TITLE, categoryCover, categoryInfo, cityRu, formatEventPrice, formatEventWhen } from '@/lib/events'

// Фирменная карточка мероприятия: превью ссылки в мессенджерах и картинка поста в Telegram-канале.
// Только наш дизайн и текст — чужие картинки здесь не используются.
export const alt = 'Мероприятие в афише «Давай сходим?»'
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const e = await getPublicEvent(slug)
  const [from, to, accent] = categoryCover(e?.category)
  const title = e?.title || EVENTS_TITLE
  const titleSize = title.length > 70 ? 48 : title.length > 40 ? 58 : 72
  const status = e?.event_status === 'cancelled' ? 'ОТМЕНЕНО' : e?.event_status === 'postponed' || e?.event_status === 'rescheduled' ? 'ПЕРЕНЕСЕНО' : null
  const place = e ? [cityRu(e.city), e.venue_name].filter(Boolean).join(', ') : 'Афиша Коста-Бланки'

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 80px',
          background: `linear-gradient(135deg, ${from} 0%, ${to} 80%)`,
          fontFamily: OG_FONT_FAMILY,
          color: '#ffffff',
          position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', right: -90, bottom: -140, width: 520, height: 520, borderRadius: 999, border: `36px solid ${accent}`, opacity: 0.18, display: 'flex' }} />
        <div style={{ position: 'absolute', right: 140, top: -60, width: 220, height: 220, borderRadius: 999, background: accent, opacity: 0.18, display: 'flex' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: 6, color: accent }}>{EVENTS_TITLE.toUpperCase()}</div>
          {e && (
            <div style={{ display: 'flex', fontSize: 24, padding: '6px 18px', borderRadius: 999, border: `2px solid ${accent}`, color: '#fff' }}>
              {categoryInfo(e.category).label}
            </div>
          )}
          {status && (
            <div style={{ display: 'flex', fontSize: 24, fontWeight: 600, padding: '6px 18px', borderRadius: 999, background: '#dc2626', color: '#fff' }}>{status}</div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 980 }}>
          <div style={{ fontSize: titleSize, fontWeight: 600, lineHeight: 1.12 }}>{title}</div>
          {e && <div style={{ fontSize: 34, fontWeight: 300, color: OG_COLORS.amberLight }}>{formatEventWhen(e)}</div>}
          <div style={{ display: 'flex', gap: 28, fontSize: 30, fontWeight: 300, color: 'rgba(255,255,255,0.75)' }}>
            <span>{place}</span>
            {e && <span style={{ color: accent }}>{formatEventPrice(e)}</span>}
          </div>
        </div>

        <Brand size={26} />
      </div>
    ),
    { ...size, fonts: await loadOgFonts() }
  )
}
