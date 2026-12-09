import type { ReactNode } from 'react'
import Link from 'next/link'
import Footer from '@/components/Footer'
import { INFO_LINKS } from '@/lib/infoLinks'

export type InfoSection = { title: string; body: ReactNode }


// Общий вид правовых страниц: продавец, доставка, возврат, условия, конфиденциальность
export default function InfoPage({ title, intro, sections, updated }: { title: string; intro?: ReactNode; sections: InfoSection[]; updated: string }) {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="px-4 py-8 md:p-16 space-y-8 max-w-3xl mx-auto w-full">
        <header className="border-b border-zinc-800 pb-6 space-y-3">
          <h1 className="text-3xl md:text-4xl font-light tracking-wide text-amber-100">{title}</h1>
          {intro && <div className="text-sm text-zinc-400 leading-relaxed">{intro}</div>}
          <p className="text-[11px] text-zinc-600 uppercase tracking-widest">Обновлено: {updated}</p>
        </header>
        {sections.map((s) => (
          <section key={s.title} className="space-y-2">
            <h2 className="text-lg text-amber-200 font-light">{s.title}</h2>
            <div className="text-sm text-zinc-300 leading-relaxed space-y-2">{s.body}</div>
          </section>
        ))}
        <nav aria-label="Информация для покупателей" className="flex flex-wrap gap-2 border-t border-zinc-800 pt-6">
          {INFO_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="px-4 py-2 rounded-full border border-zinc-800 text-[11px] text-zinc-400 hover:border-amber-500/50 hover:text-amber-300">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
      <Footer />
    </main>
  )
}
