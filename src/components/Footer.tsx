import Link from 'next/link'
import { BUSINESS } from '@/lib/business'
import { INFO_LINKS } from '@/lib/infoLinks'

// Кнопка Instagram в подвале временно скрыта. Поставьте true, чтобы вернуть.
const SHOW_INSTAGRAM = false

const FOOTER_LINKS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: 'Агентство',
    links: [
      { href: '/organizatsiya-prazdnikov', label: 'Организация под ключ' },
      { href: '/wedding', label: 'Свадьбы на Коста-Бланке' },
      { href: '/en/event-planning', label: 'Event planning (EN)' },
      { href: '/wedding/en', label: 'Weddings in Spain (EN)' },
      { href: '/planner', label: 'Планер праздника' },
    ],
  },
  {
    title: 'Специалисты',
    links: [
      { href: '/specialists/vedushchiy', label: 'Ведущие' },
      { href: '/specialists/dj', label: 'DJ' },
      { href: '/specialists/fotograf', label: 'Фотографы' },
      { href: '/specialists/videograf', label: 'Видеографы' },
      { href: '/specialists/dekorator', label: 'Декораторы' },
      { href: '/specialists/ploshchadka', label: 'Площадки' },
    ],
  },
  {
    title: 'Афиша',
    links: [
      { href: '/events?city=Torrevieja', label: 'Торревьеха' },
      { href: '/events?city=Alicante', label: 'Аликанте' },
      { href: '/events?city=Benidorm', label: 'Бенидорм' },
      { href: '/events?city=Valencia', label: 'Валенсия' },
      { href: '/events', label: 'Вся афиша' },
    ],
  },
  {
    title: 'AZUKITA',
    links: [
      { href: '/tenders', label: 'Быстрый тендер' },
      { href: '/courses', label: 'Академия AZUKITA' },
      { href: '/digital', label: 'AZUKITA Digital' },
      { href: '/rules', label: 'Правила сервиса' },
    ],
  },
]

// Партнёрам и рекламодателям: ссылки сразу открывают WhatsApp с готовым текстом
const PARTNER_LINKS: { label: string; text: string }[] = [
  { label: 'Кабинет специалиста', text: 'Здравствуйте! Хочу добавить кабинет специалиста на Azukita Pro.' },
  { label: 'Стать партнёром', text: 'Здравствуйте! Хочу стать партнером Azukita Pro.' },
  { label: 'Разместить акцию', text: 'Здравствуйте! Хочу разместить акцию на сайте Azukita Pro.' },
  { label: 'Рекламные места', text: 'Здравствуйте! Интересуют рекламные места на сайте Azukita Pro.' },
]
const waLink = (text: string) => `https://wa.me/34641551245?text=${encodeURIComponent(text)}`

const SOCIALS: { href: string; title: string; path: string; hover: string; show: boolean }[] = [
  { href: 'https://wa.me/34641551245', title: 'WhatsApp', path: 'M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z', hover: 'hover:border-emerald-500/50 hover:text-emerald-400', show: true },
  { href: 'https://t.me/+cWcWPCBy92djZDdi', title: 'Telegram', path: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.12.03-1.99 1.27-5.62 3.72-.53.36-1.01.54-1.44.53-.47-.01-1.37-.26-2.03-.48-.82-.27-1.47-.42-1.42-.88.03-.25.38-.51 1.05-.78 4.11-1.79 6.85-2.97 8.22-3.55 3.91-1.67 4.72-1.96 5.25-1.97.12 0 .39.03.56.17.15.12.19.28.21.4-.02.07-.02.2-.04.35z', hover: 'hover:border-sky-500/50 hover:text-sky-400', show: true },
  { href: 'https://www.instagram.com/pogrebnyak.evgenii', title: 'Instagram', path: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z', hover: 'hover:border-pink-500/50 hover:text-pink-400', show: SHOW_INSTAGRAM },
  { href: 'https://www.youtube.com/@moiludimedia', title: 'YouTube', path: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z', hover: 'hover:border-red-500/50 hover:text-red-400', show: true },
]

const heading = 'text-zinc-200 font-medium uppercase tracking-wider text-[11px] mb-3'
const link = 'text-zinc-500 hover:text-amber-400 transition'

export default function Footer() {
  return (
    <footer className="w-full bg-[#050505] border-t border-zinc-800/80 text-zinc-400 text-xs mt-20">
      <div className="max-w-6xl mx-auto px-6 md:px-12 py-12 space-y-10">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_3fr]">
          {/* Бренд, контакты и соцсети */}
          <div className="space-y-4">
            <Link href="/" className="inline-block text-lg font-light tracking-wide text-amber-100">
              AZUKITA <span className="text-amber-400">PRO</span>
            </Link>
            <p className="text-zinc-500 leading-relaxed max-w-xs">
              Ивент-агентство и проверенные специалисты на Коста-Бланке: свадьбы, праздники и корпоративы под ключ.
            </p>
            <div className="space-y-1">
              <a href="tel:+34641551245" className="inline-block text-amber-400 font-mono font-medium text-sm hover:underline">
                +34 641 55 12 45
              </a>
              <p className="text-zinc-600">Аликанте · Торревьеха · Бенидорм · Алтея · Валенсия</p>
            </div>
            <div className="flex items-center gap-2">
              {SOCIALS.filter((s) => s.show).map((s) => (
                <a
                  key={s.title}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={s.title}
                  aria-label={s.title}
                  className={`w-10 h-10 md:w-9 md:h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-300 transition ${s.hover}`}
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d={s.path} />
                  </svg>
                </a>
              ))}
            </div>
          </div>

          {/* Ссылки на разделы: помогают посетителям и поисковикам найти услуги агентства */}
          <nav aria-label="Разделы сайта" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-8">
            {FOOTER_LINKS.map((col) => (
              <div key={col.title}>
                <p className={heading}>{col.title}</p>
                <ul className="space-y-2">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className={link}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div>
              <p className={heading}>Партнёрам</p>
              <ul className="space-y-2">
                {PARTNER_LINKS.map((l) => (
                  <li key={l.label}>
                    <a href={waLink(l.text)} target="_blank" rel="noopener noreferrer" className={link}>
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>

        {/* Покупателям: продавец, доставка, возврат (нужно для Google Merchant Center) */}
        <nav aria-label="Покупателям" className="flex flex-wrap gap-x-5 gap-y-2 text-[11px]">
          {INFO_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={link}>
              {l.label}
            </Link>
          ))}
        </nav>
        {(BUSINESS.legalName || BUSINESS.taxId) && (
          <p className="text-[11px] text-zinc-600">
            {[BUSINESS.legalName, BUSINESS.taxId && 'NIF ' + BUSINESS.taxId, BUSINESS.address, BUSINESS.email].filter(Boolean).join(' · ')}
          </p>
        )}

        {/* Нижняя строка */}
        <div className="pt-6 border-t border-zinc-900 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-zinc-600">
          <p>© 2026 Azukita Market. Все права защищены.</p>
          <p>
            Made with{' '}
            <a href="https://www.instagram.com/yak.ads/" target="_blank" rel="noopener noreferrer" className="text-amber-400 font-medium hover:underline">
              YAK.ads
            </a>
          </p>
        </div>
      </div>
    </footer>
  )
}
