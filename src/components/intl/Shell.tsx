// Общая обёртка испанских и английских страниц: подвал, форма заявки, хлебные крошки.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { SOCIALS } from '@/components/Footer'
import { INTL_CATEGORIES } from '@/lib/intl/categories'
import { INTL_CITIES, cityPaths } from '@/lib/intl/cities'
import { AGENCY_PATHS, HOME_PATH, WEDDING_PATHS, categoryPaths, type IntlLang } from '@/lib/intl/core'
import { UI } from '@/lib/intl/ui'
import { getFilledCategories } from '@/lib/server/intlData'
import QuoteForm from './QuoteForm'

const heading = 'text-zinc-200 font-medium uppercase tracking-wider text-[11px] mb-3'
const link = 'text-zinc-500 hover:text-amber-400 transition'

async function IntlFooter({ lang }: { lang: IntlLang }) {
  const t = UI[lang].footer
  const cats = (await getFilledCategories()).slice(0, 6)
  return (
    <footer className="w-full bg-[#050505] border-t border-zinc-800/80 text-zinc-400 text-xs mt-20">
      <div className="max-w-6xl mx-auto px-6 md:px-12 py-12 grid gap-10 lg:grid-cols-[1.2fr_2fr]">
        <div className="space-y-4">
          <Link href={HOME_PATH[lang]} className="inline-block text-lg font-light tracking-wide text-amber-100">
            AZUKITA <span className="text-amber-400">PRO</span>
          </Link>
          <p className="text-zinc-500 leading-relaxed max-w-xs">{t.about}</p>
          <a href="tel:+34641551245" className="inline-block text-amber-400 font-mono font-medium text-sm hover:underline">
            +34 641 55 12 45
          </a>
          <p className="text-zinc-600">Alicante · Torrevieja · Benidorm · Altea · Valencia</p>
          <div className="flex items-center gap-2">
            {SOCIALS.filter((s) => s.show && s.title !== 'Telegram').map((s) => (
              <a key={s.title} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.title} className={`w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-300 transition ${s.hover}`}>
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d={s.path} />
                </svg>
              </a>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">
          <div>
            <p className={heading}>{t.agency}</p>
            <ul className="space-y-2">
              <li><Link href={AGENCY_PATHS[lang]} className={link}>{t.planning}</Link></li>
              <li><Link href={WEDDING_PATHS[lang]} className={link}>{t.weddings}</Link></li>
            </ul>
          </div>
          <div>
            <p className={heading}>{t.cities}</p>
            <ul className="space-y-2">
              {INTL_CITIES.map((c) => (
                <li key={c.slug}><Link href={cityPaths(c.slug)[lang]} className={link}>{c.name}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <p className={heading}>{t.pros}</p>
            <ul className="space-y-2">
              {cats.map((c) => {
                const paths = categoryPaths(c)
                return paths && (
                  <li key={c}><Link href={paths[lang]} className={link}>{INTL_CATEGORIES[c][lang].many}</Link></li>
                )
              })}
              <li><Link href={`${HOME_PATH[lang]}#catalog`} className={link}>{t.all}</Link></li>
            </ul>
          </div>
          <div>
            <p className={heading}>{t.legal}</p>
            <ul className="space-y-2">
              {/* Правовые страницы пока только на русском */}
              {t.legalLinks.map(([href, label]) => (
                <li key={href}><Link href={href} hrefLang="ru" className={link}>{label} (RU)</Link></li>
              ))}
            </ul>
          </div>
        </div>
        <p className="text-[11px] text-zinc-600">© 2026 AZUKITA PRO</p>
      </div>
    </footer>
  )
}

export function IntlPage({ lang, children }: { lang: IntlLang; children: ReactNode }) {
  return (
    <main lang={lang} className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="px-4 md:px-6 pt-3.5 pb-12 md:pt-7 space-y-10 max-w-6xl mx-auto w-full">{children}</div>
      <IntlFooter lang={lang} />
    </main>
  )
}

export function Enquiry({ lang, title, text, professional }: { lang: IntlLang; title: string; text: string; professional?: string }) {
  return (
    <section id="enquiry" aria-labelledby="enquiry-title" className="scroll-mt-24 az-card space-y-5">
      <div className="space-y-2">
        <h2 id="enquiry-title" className="text-xl md:text-2xl font-light text-amber-100">{title}</h2>
        <p className="text-sm text-zinc-400">{text}</p>
      </div>
      <QuoteForm lang={lang} professional={professional} />
    </section>
  )
}

export const tileLabels = (lang: IntlLang) => ({ ...UI[lang].tile, onRequest: UI[lang].onRequest })
