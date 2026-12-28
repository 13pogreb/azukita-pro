'use client'

// Переключатель языка в шапке. Ссылки всегда есть в HTML: по ним Google находит другие версии страницы.
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { samePageInLangs, langOfPath, type SiteLang } from '@/lib/intl/core'

const NAMES: [SiteLang, string][] = [['es', 'Español'], ['en', 'English'], ['ru', 'Русский']]

export default function LangSwitch({ pathname }: { pathname: string }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const current = langOfPath(pathname)
  const paths = samePageInLangs(pathname)

  useEffect(() => {
    const close = (e: Event) => {
      const el = ref.current
      if (!el?.open) return
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !el.contains(e.target as Node)) el.open = false
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={`Language: ${current.toUpperCase()}`}
        className="list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none flex items-center gap-1 h-11 px-2 rounded-xl text-[13px] font-bold hover:bg-zinc-800 transition"
      >
        {current.toUpperCase()}
        <span aria-hidden="true" className="text-[9px]">▼</span>
      </summary>
      <div className="absolute right-0 mt-2 w-40 rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/60 py-2 z-50">
        {NAMES.map(([lang, name]) => (
          <Link
            key={lang}
            href={paths[lang]}
            hrefLang={lang}
            lang={lang}
            aria-current={lang === current ? 'page' : undefined}
            onClick={() => {
              if (ref.current) ref.current.open = false
            }}
            className={`block px-4 py-2.5 text-sm transition ${lang === current ? 'text-amber-300 bg-amber-500/10' : 'text-zinc-300 hover:bg-zinc-900'}`}
          >
            {name}
          </Link>
        ))}
      </div>
    </details>
  )
}
