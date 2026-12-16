import { EVENTS_TITLE, categoryCover, categoryInfo, cityRu } from '@/lib/events'

// Фирменная обложка «Давай сходим?» для мероприятий без своей афиши.
// Цвет зависит от категории, картинка не скачивается — это чистый CSS.
export default function EventCover({
  category,
  city,
  size = 'card',
  cardTitle,
}: {
  category: string
  city: string | null
  size?: 'card' | 'large'
  cardTitle?: string
}) {
  const [from, to, accent] = categoryCover(category)
  const cat = categoryInfo(category)
  const large = size === 'large'
  if (cardTitle && !large) {
    // Branded typographic poster — deliberately NOT a photo of the artist or official poster.
    const variant = Array.from(cardTitle).reduce((sum,ch) => (sum*31+ch.codePointAt(0)!)>>>0,0)%4
    const glow = ['100% 0%', '100% 100%', '0% 100%', '100% 50%'][variant]
    return (
      <div aria-hidden="true" className="relative h-full w-full overflow-hidden select-none" style={{background:`radial-gradient(ellipse at ${glow}, ${accent}40, transparent 56%), linear-gradient(${125+variant*15}deg, ${from}, ${to} 88%)`}}>
        <div className="absolute -right-10 -bottom-24 size-56 rounded-full border-[18px] opacity-20" style={{borderColor:accent}} />
        <div className="absolute right-0 bottom-0 h-full w-1/3 opacity-10" style={{backgroundImage:`repeating-linear-gradient(130deg, ${accent} 0px, ${accent} 1px, transparent 1px, transparent 13px)`}} />
        <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-5">
          <span className="self-start max-w-[65%] truncate text-[10px] uppercase tracking-[0.18em] font-semibold" style={{color:accent}}>{cat.label}</span>
          <div className="relative flex items-end gap-3">
            <span className="min-w-0 flex-1 text-[clamp(1.05rem,3vw,1.55rem)] uppercase leading-tight font-bold text-white line-clamp-3 break-words">{cardTitle}</span>
            <span className="shrink-0 text-3xl opacity-70">{cat.emoji}</span>
          </div>
          <span className="text-[9px] uppercase tracking-[0.23em] font-semibold" style={{color:accent}}>{EVENTS_TITLE}</span>
        </div>
      </div>
    )
  }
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

