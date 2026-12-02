// Общие части картинок-превью (то, что видно при отправке ссылки в WhatsApp, Telegram и т. п.).
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const OG_FONT_FAMILY = 'Montserrat, MontserratCyr'

export const OG_SIZE = { width: 1200, height: 630 }

export const OG_COLORS = {
  bg: '#0a0a0a',
  amber: '#f59e0b',
  amberLight: '#fef3c7',
  muted: '#a1a1aa',
  border: '#27272a',
}

// Montserrat (SIL Open Font License) — нужен шрифт с кириллицей, встроенный её не содержит.
export async function loadOgFonts() {
  // Пути записаны полностью, чтобы Vercel точно положил файлы шрифтов в сборку.
  // Латиница и кириллица лежат в разных файлах, поэтому у них разные имена (см. OG_FONT_FAMILY).
  const [latin300, cyr300, latin600, cyr600] = await Promise.all([
    readFile(join(process.cwd(), 'src/lib/og/montserrat-latin-300-normal.woff')),
    readFile(join(process.cwd(), 'src/lib/og/montserrat-cyrillic-300-normal.woff')),
    readFile(join(process.cwd(), 'src/lib/og/montserrat-latin-600-normal.woff')),
    readFile(join(process.cwd(), 'src/lib/og/montserrat-cyrillic-600-normal.woff')),
  ])
  return [
    { name: 'Montserrat', data: latin300, weight: 300 as const, style: 'normal' as const },
    { name: 'MontserratCyr', data: cyr300, weight: 300 as const, style: 'normal' as const },
    { name: 'Montserrat', data: latin600, weight: 600 as const, style: 'normal' as const },
    { name: 'MontserratCyr', data: cyr600, weight: 600 as const, style: 'normal' as const },
  ]
}

export function Brand({ size = 28 }: { size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ width: 12, height: 12, borderRadius: 999, background: OG_COLORS.amber }} />
      <div style={{ fontSize: size, fontWeight: 600, letterSpacing: 8, color: OG_COLORS.amber }}>AZUKITA PRO</div>
    </div>
  )
}
