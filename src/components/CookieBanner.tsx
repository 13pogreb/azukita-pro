'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LEGAL_PATHS, langOfPath } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import { CONSENT_EVENT, readConsent, saveConsent } from '@/lib/cookieConsent'

// Плашка согласия на cookie статистики. Показывается, пока посетитель не выбрал.
const RU = {
  text: 'Мы используем cookie, чтобы сайт работал, и, с вашего согласия, Google Analytics для статистики посещений.',
  more: 'Подробнее',
  accept: 'Принять',
  deny: 'Только необходимые',
}

export default function CookieBanner() {
  const lang = langOfPath(usePathname() || '/')
  const t = lang === 'ru' ? RU : UI[lang].cookie
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const sync = () => setOpen(readConsent() === null)
    const t = window.setTimeout(sync, 0)
    window.addEventListener(CONSENT_EVENT, sync)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener(CONSENT_EVENT, sync)
    }
  }, [])

  if (!open) return null
  return (
    <div className="az-above-nav fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950/95 p-4 text-xs text-zinc-300 shadow-2xl backdrop-blur sm:inset-x-auto sm:right-4">
      <p className="leading-relaxed">
        {t.text}{' '}
        <Link href={LEGAL_PATHS.privacy[lang]} className="text-amber-300 underline underline-offset-4">
          {t.more}
        </Link>
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => saveConsent('granted')}
          className="rounded-full bg-amber-500 px-5 py-2 text-[11px] font-bold uppercase tracking-widest text-zinc-950 hover:bg-amber-400"
        >
          {t.accept}
        </button>
        <button
          type="button"
          onClick={() => saveConsent('denied')}
          className="rounded-full border border-zinc-700 px-5 py-2 text-[11px] uppercase tracking-widest text-zinc-300 hover:border-amber-500/50"
        >
          {t.deny}
        </button>
      </div>
    </div>
  )
}
