// Карточка специалиста в каталоге: квадратное фото, имя, категория, цена.
import Link from 'next/link'
import OptimizedPhoto from '@/components/OptimizedPhoto'
import Icon from '@/components/ui/Icon'
import { CashbackBadge } from '@/components/Loyalty'

export default function SpecialistTile({
  spec,
  category,
  isTop,
  isPro,
  cashback,
  location,
  intl,
}: {
  spec: { id: string; full_name: string | null; avatar_url: string | null; description: string | null; price: string | null }
  category: string
  isTop: boolean
  isPro: boolean
  cashback?: number
  location?: string | null
  // Испанская и английская версии: свой адрес анкеты и подписи
  intl?: { href: string; top: string; verified: string; verifiedTitle: string; more: string; noText: string; onRequest: string }
}) {
  const name = spec.full_name || 'Специалист'
  const href = intl?.href ?? `/specialist/${spec.id}`
  return (
    <article className="az-tile">
      <Link href={href} className="az-pic" tabIndex={-1} aria-hidden="true">
        {spec.avatar_url ? (
          <OptimizedPhoto width={480} height={480} sizes="(max-width: 640px) 50vw, 260px" src={spec.avatar_url} loading="lazy" decoding="async" alt="" />
        ) : (
          <span className="az-letter">{name.trim().charAt(0).toUpperCase()}</span>
        )}
        {isTop && (
          <span className="az-tag">
            <Icon name={isPro ? 'crown' : 'task'} />
            {isPro ? 'PRO' : (intl?.top ?? 'Топ')}
          </span>
        )}
      </Link>
      <div className="az-tile-body">
        <h3 className="text-base md:text-lg text-amber-100 break-words w-full">{name}</h3>
        <p className="text-xs text-zinc-400">{category}</p>
        {location && <p className="text-xs text-zinc-400">{location}</p>}
        <p className="az-tile-text">{spec.description || (intl?.noText ?? 'Описание программы и услуг пока не добавлено.')}</p>
        <div className="flex flex-wrap gap-1.5">
          <span className="az-tag is-ok" title={intl?.verifiedTitle ?? 'Анкета прошла проверку AZUKITA'}>
            <Icon name="check" />
            {intl?.verified ?? 'Проверен'}
          </span>
          {cashback != null && <CashbackBadge percent={cashback} />}
        </div>
        <span className="az-price">{spec.price || (intl?.onRequest ?? 'Цена по запросу')}</span>
        <Link href={href} className="az-btn" aria-label={`${intl?.more ?? 'Подробнее'}: ${name}`}>
          {intl?.more ?? 'Подробнее'}
        </Link>
      </div>
    </article>
  )
}
