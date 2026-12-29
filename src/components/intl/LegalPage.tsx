// Правовые страницы на испанском и английском
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LEGAL_KEYS, LEGAL_PATHS, legalKeyBySlug, type IntlLang } from '@/lib/intl/core'
import { LEGAL, LEGAL_UI } from '@/lib/intl/legal'
import { intlMetadata } from './HomePage'

type Params = Promise<{ page: string }>
const link = 'text-amber-300 underline underline-offset-4'

export const legalParams = (lang: IntlLang) => LEGAL_KEYS.map((key) => ({ page: LEGAL_PATHS[key][lang].split('/').pop()! }))

export async function legalMetadata(lang: IntlLang, params: Params): Promise<Metadata> {
  const key = legalKeyBySlug(lang, (await params).page)
  if (!key) return { robots: { index: false, follow: false } }
  return intlMetadata(lang, `${LEGAL[lang][key].title} | AZUKITA`, LEGAL[lang][key].description, LEGAL_PATHS[key])
}

/** Превращает [текст](адрес) в ссылки */
function Rich({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (!m) return part
    return m[2].startsWith('/')
      ? <Link key={i} href={m[2]} className={link}>{m[1]}</Link>
      : <a key={i} href={m[2]} className={link}>{m[1]}</a>
  })
}

export default async function LegalPage({ lang, params }: { lang: IntlLang; params: Params }) {
  const key = legalKeyBySlug(lang, (await params).page)
  if (!key) notFound()
  const t = LEGAL[lang][key]
  const ui = LEGAL_UI[lang]
  return (
    <article className="max-w-3xl space-y-8">
      <header className="border-b border-zinc-800 pb-6 space-y-3">
        <h1 className="text-3xl md:text-4xl font-light text-amber-100">{t.title}</h1>
        {t.intro && <p className="text-sm text-zinc-400 leading-relaxed">{t.intro}</p>}
        <p className="text-xs text-zinc-500">{ui.updated}: {t.updated}</p>
      </header>
      {t.sections.map((s) => {
        const items = s.text.filter((p) => p.startsWith('- '))
        return (
          <section key={s.title} className="space-y-2">
            <h2 className="text-lg text-amber-200 font-light">{s.title}</h2>
            <div className="text-sm text-zinc-300 leading-relaxed space-y-2">
              {s.details && (
                <dl>
                  {s.details.map(([label, value, href]) => (
                    <div key={label} className="flex flex-col sm:flex-row sm:gap-4 py-2 border-b border-zinc-900">
                      <dt className="sm:w-56 shrink-0 text-zinc-500">{label}</dt>
                      <dd className="text-zinc-200">{href ? <a href={href} className={link}>{value}</a> : value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {s.text.filter((p) => !p.startsWith('- ')).map((p) => <p key={p}><Rich text={p} /></p>)}
              {items.length > 0 && (
                <ul className="list-disc pl-5 space-y-1">
                  {items.map((p) => <li key={p}><Rich text={p.slice(2)} /></li>)}
                </ul>
              )}
            </div>
          </section>
        )
      })}
      <nav aria-label={ui.nav} className="flex flex-wrap gap-2 border-t border-zinc-800 pt-6">
        {LEGAL_KEYS.map((k) => (
          <Link key={k} href={LEGAL_PATHS[k][lang]} aria-current={k === key ? 'page' : undefined} className="az-tag">
            {LEGAL[lang][k].label}
          </Link>
        ))}
      </nav>
    </article>
  )
}
