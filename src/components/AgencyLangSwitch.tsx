import Link from 'next/link'
import { AGENCY_PATH, AGENCY_PATH_EN } from '@/lib/agency'

// Переключатель RU / EN для страницы агентства
export default function AgencyLangSwitch({ current }: { current: 'ru' | 'en' }) {
  const items = [
    { lang: 'ru' as const, label: 'RU', href: AGENCY_PATH, title: 'Русский' },
    { lang: 'en' as const, label: 'EN', href: AGENCY_PATH_EN, title: 'English' },
  ]
  return (
    <nav aria-label={current === 'en' ? 'Language' : 'Язык'} className="flex justify-end gap-1 text-xs">
      {items.map((i) =>
        i.lang === current ? (
          <span key={i.lang} aria-current="page" className="px-3 py-1.5 rounded-full bg-amber-500 text-zinc-950 font-bold">
            {i.label}
          </span>
        ) : (
          <Link key={i.lang} href={i.href} hrefLang={i.lang} title={i.title} className="px-3 py-1.5 rounded-full border border-zinc-700 hover:border-zinc-500 text-zinc-300">
            {i.label}
          </Link>
        )
      )}
    </nav>
  )
}
