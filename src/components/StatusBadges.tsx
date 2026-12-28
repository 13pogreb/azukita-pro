// Плашки специалиста: ✓ Проверен (анкета прошла модерацию), <Icon name="task" /> Топ, <Icon name="crown" /> AZUKITA PRO (золотая).
// PRO включает Топ, поэтому у участника клуба видны обе плашки.
import Icon from '@/components/ui/Icon'
import Link from 'next/link'
import { isPro, isTop, type Membership } from '@/lib/membership'

export default function StatusBadges({
  membership,
  verified = true,
  linkPro = false,
}: {
  membership: Membership | null | undefined
  verified?: boolean
  linkPro?: boolean
}) {
  const pro = isPro(membership)
  const top = isTop(membership)
  const proBadge = (
    <span
      className="az-tag is-pro"
      title="Участник клуба AZUKITA PRO (только по приглашению)"
    >
      <Icon name="crown" /> AZUKITA PRO
    </span>
  )
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {pro && (linkPro ? <Link href="/pro">{proBadge}</Link> : proBadge)}
      {top && (
        <span
          className="az-tag is-top"
          title="Топ специалист"
        >
          <Icon name="task" /> Топ
        </span>
      )}
      {verified && (
        <span
          className="az-tag is-ok"
          title="Анкета прошла проверку AZUKITA"
        >
          <Icon name="check" /> Проверен
        </span>
      )}
    </div>
  )
}
