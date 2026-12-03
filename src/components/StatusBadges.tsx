// Плашки специалиста: ✓ Проверен (анкета прошла модерацию), ⭐ Топ, 👑 AZUKITA PRO (золотая).
// PRO включает Топ, поэтому у участника клуба видны обе плашки.
import Link from 'next/link'
import { isPro, isTop, type Membership } from '@/lib/membership'

export default function StatusBadges({
  membership,
  verified = true,
  size = 'sm',
  linkPro = false,
}: {
  membership: Membership | null | undefined
  verified?: boolean
  size?: 'sm' | 'md'
  linkPro?: boolean
}) {
  const pad = size === 'md' ? 'px-3 py-1 text-[10px]' : 'px-2.5 py-0.5 text-[10px]'
  const pro = isPro(membership)
  const top = isTop(membership)
  const proBadge = (
    <span
      className={`${pad} font-bold uppercase tracking-wider rounded-full whitespace-nowrap bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-zinc-950 border border-amber-200 shadow-md shadow-amber-500/30`}
      title="Участник клуба AZUKITA PRO (только по приглашению)"
    >
      👑 AZUKITA PRO
    </span>
  )
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {pro && (linkPro ? <Link href="/pro">{proBadge}</Link> : proBadge)}
      {top && (
        <span
          className={`${pad} font-bold uppercase tracking-wider rounded-full whitespace-nowrap bg-amber-500/15 text-amber-300 border border-amber-500/40`}
          title="Топ специалист"
        >
          ⭐ Топ
        </span>
      )}
      {verified && (
        <span
          className={`${pad} rounded-full whitespace-nowrap bg-blue-500/15 text-blue-300 border border-blue-500/30`}
          title="Анкета прошла проверку AZUKITA"
        >
          ✓ Проверен
        </span>
      )}
    </div>
  )
}
