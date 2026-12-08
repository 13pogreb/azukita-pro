import { EVENTS_TITLE, categoryCover, categoryInfo, cityRu } from '@/lib/events'

// Фирменная обложка «Давай сходим?» для мероприятий без своей афиши.
// Цвет зависит от категории, картинка не скачивается — это чистый CSS.
export default function EventCover({
  category,
  city,
  size = 'card',
}: {
  category: string
  city: string | null
  size?: 'card' | 'large'
}) {
  const [from, to, accent] = categoryCover(category)
  const cat = categoryInfo(category)
  const large = size === 'large'
  return (
    <div
      className="relative w-full h-full overflow-hidden select-none"
      style={{ background: `radial-gradient(circle at 85% 15%, ${accent}33 0%, transparent 45%), linear-gradient(135deg, ${from} 0%, ${to} 85%)` }}
    >
      {/* Декор: кольца в цвет категории */}
      <div className="absolute -right-10 -bottom-16 rounded-full border-[18px] opacity-20" style={{ width: large ? 360 : 220, height: large ? 360 : 220, borderColor: accent }} />
      <div className="absolute right-16 -top-10 rounded-full opacity-25" style={{ width: large ? 140 : 90, height: large ? 140 : 90, background: accent, filter: 'blur(30px)' }} />
      <div className={`absolute ${large ? 'right-10 bottom-6 text-[150px]' : 'right-5 bottom-3 text-[84px]'} leading-none opacity-90 drop-shadow-[0_8px_24px_rgba(0,0,0,0.5)]`}>{cat.emoji}</div>
      <div className={`absolute ${large ? 'left-8 top-8' : 'left-4 bottom-4'} flex flex-col gap-1`}>
        <span className={`${large ? 'text-xs' : 'text-[9px]'} uppercase tracking-[0.35em] font-semibold`} style={{ color: accent }}>
          {EVENTS_TITLE}
        </span>
        <span className={`${large ? 'text-3xl' : 'text-lg'} font-light text-white/95 leading-tight`}>{cat.label}</span>
        {city && <span className={`${large ? 'text-sm' : 'text-[11px]'} text-white/60`}>{cityRu(city)}</span>}
      </div>
    </div>
  )
}
