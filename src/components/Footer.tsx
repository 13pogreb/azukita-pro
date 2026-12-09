'use client'

import Link from 'next/link'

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
      { href: '/prokonkurs', label: 'AZUKITA Digital' },
      { href: '/rules', label: 'Правила' },
    ],
  },
]

export default function Footer() {
  return (
    <footer className="w-full bg-[#050505] border-t border-zinc-800/80 text-zinc-400 text-xs py-12 px-6 md:px-12 mt-20">
      <div className="max-w-4xl mx-auto space-y-10 text-center">
        
        {/* Верхняя плашка с красивыми современными иконками преимуществ */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pb-10 border-b border-zinc-800/60 text-left sm:text-center">
          
          {/* Ивент / Мероприятия */}
          <div className="flex flex-col sm:items-center items-start gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400 shadow-sm">
              <svg className="w-5 h-5 fill-none stroke-current stroke-[1.75]" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385c.132.553-.47.993-.93.69l-4.738-3.04a.563.563 0 00-.586 0L6.982 20.54c-.46.303-1.062-.137-.93-.69l1.285-5.385a.563.563 0 00-.182-.557l-4.204-3.602c-.38-.325-.178-.948.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
              </svg>
            </div>
            <div>
              <h4 className="text-zinc-200 font-medium uppercase tracking-wider mb-1">Лучшие ивенты</h4>
              <p className="text-zinc-500 text-[11px]">Специалисты, которых мы отобрали сами, и площадки на Коста-Бланке и по всей Испании.</p>
            </div>
          </div>

          {/* Качество / Звезда */}
          <div className="flex flex-col sm:items-center items-start gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400 shadow-sm">
              <svg className="w-5 h-5 fill-none stroke-current stroke-[1.75]" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
              </svg>
            </div>
            <div>
              <h4 className="text-zinc-200 font-medium uppercase tracking-wider mb-1">Гарантия качества</h4>
              <p className="text-zinc-500 text-[11px]">Каждую анкету проверяем вручную перед публикацией.</p>
            </div>
          </div>

          {/* Оплата / Безопасность */}
          <div className="flex flex-col sm:items-center items-start gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400 shadow-sm">
              <svg className="w-5 h-5 fill-none stroke-current stroke-[1.75]" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
              </svg>
            </div>
            <div>
              <h4 className="text-zinc-200 font-medium uppercase tracking-wider mb-1">Удобная оплата</h4>
              <p className="text-zinc-500 text-[11px]">Безопасные расчеты и прямая связь с исполнителями.</p>
            </div>
          </div>

          {/* Поддержка */}
          <div className="flex flex-col sm:items-center items-start gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-400 shadow-sm">
              <svg className="w-5 h-5 fill-none stroke-current stroke-[1.75]" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h4 className="text-zinc-200 font-medium uppercase tracking-wider mb-1">Поддержка в WhatsApp</h4>
              <p className="text-zinc-500 text-[11px]">Организация праздников под ключ и помощь на каждом этапе.</p>
            </div>
          </div>

        </div>

        {/* Основной контент футера */}
        <div className="flex flex-col items-center space-y-8">
          
          {/* Ссылки на WhatsApp для партнеров и рекламы */}
          <div className="space-y-3">
            <h4 className="text-zinc-200 font-medium uppercase tracking-wider text-xs">Партнерам и реклама</h4>
            <ul className="flex flex-wrap justify-center gap-6 text-[11px]">
              <li>
                <a 
                  href="https://wa.me/34641551245?text=Здравствуйте!%20Хочу%20разместить%20акцию%20на%20сайте%20Azukita%20Pro." 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="inline-block py-2 md:py-0 hover:text-amber-400 transition"
                >
                  Разместить акцию
                </a>
              </li>
              <li>
                <a 
                  href="https://wa.me/34641551245?text=Здравствуйте!%20Хочу%20стать%20партнером%20Azukita%20Pro." 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="inline-block py-2 md:py-0 hover:text-amber-400 transition"
                >
                  Стать партнером
                </a>
              </li>
              <li>
                <a 
                  href="https://wa.me/34641551245?text=Здравствуйте!%20Интересуют%20рекламные%20места%20на%20сайте%20Azukita%20Pro." 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="inline-block py-2 md:py-0 hover:text-amber-400 transition"
                >
                  Рекламные места
                </a>
              </li>
              <li>
                <a 
                  href="https://wa.me/34641551245?text=Здравствуйте!%20Хочу%20добавить%20кабинет%20специалиста%20на%20Azukita%20Pro." 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="inline-block py-2 md:py-0 hover:text-amber-400 transition"
                >
                  Кабинет специалиста
                </a>
              </li>
            </ul>
          </div>

          {/* Контакты и связь */}
          <div className="space-y-2">
            <h4 className="text-zinc-200 font-medium uppercase tracking-wider text-xs">Контакты и связь</h4>
            <div className="text-[11px] space-y-1">
              <a href="tel:+34641551245" className="inline-block py-2 md:py-0 text-amber-400 font-mono font-medium text-sm hover:underline">+34 641 55 12 45</a>
              <p className="text-zinc-500">Испания · Мадрид · Барселона · Валенсия · Аликанте · Малага</p>
            </div>
          </div>

          {/* Иконки соцсетей по центру */}
          <div className="flex items-center justify-center gap-3 pt-1">
            {/* Telegram */}
            <a 
              href="https://t.me/+cWcWPCBy92djZDdi" 
              target="_blank" 
              rel="noopener noreferrer" 
              title="Telegram"
              className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-sky-500/50 hover:bg-sky-500/10 flex items-center justify-center text-zinc-300 hover:text-sky-400 transition duration-300 shadow-sm group"
            >
              <svg className="w-4 h-4 fill-current group-hover:scale-110 transition duration-300" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.12.03-1.99 1.27-5.62 3.72-.53.36-1.01.54-1.44.53-.47-.01-1.37-.26-2.03-.48-.82-.27-1.47-.42-1.42-.88.03-.25.38-.51 1.05-.78 4.11-1.79 6.85-2.97 8.22-3.55 3.91-1.67 4.72-1.96 5.25-1.97.12 0 .39.03.56.17.15.12.19.28.21.4-.02.07-.02.2-.04.35z"/>
              </svg>
            </a>

            {/* Instagram — временно скрыт. Чтобы вернуть, поставьте SHOW_INSTAGRAM = true вверху файла */}
            {SHOW_INSTAGRAM && (
              <a 
                href="https://www.instagram.com/pogrebnyak.evgenii" 
                target="_blank" 
                rel="noopener noreferrer" 
                title="Instagram"
                className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-pink-500/50 hover:bg-pink-500/10 flex items-center justify-center text-zinc-300 hover:text-pink-400 transition duration-300 shadow-sm group"
              >
                <svg className="w-4 h-4 fill-current group-hover:scale-110 transition duration-300" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                </svg>
              </a>
            )}

            {/* YouTube */}
            <a 
              href="https://www.youtube.com/@moiludimedia" 
              target="_blank" 
              rel="noopener noreferrer" 
              title="YouTube"
              className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-red-500/50 hover:bg-red-500/10 flex items-center justify-center text-zinc-300 hover:text-red-400 transition duration-300 shadow-sm group"
            >
              <svg className="w-4 h-4 fill-current group-hover:scale-110 transition duration-300" viewBox="0 0 24 24">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
              </svg>
            </a>

            {/* WhatsApp */}
            <a 
              href="https://wa.me/34641551245" 
              target="_blank" 
              rel="noopener noreferrer" 
              title="WhatsApp"
              className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500/50 hover:bg-emerald-500/10 flex items-center justify-center text-zinc-300 hover:text-emerald-400 transition duration-300 shadow-sm group"
            >
              <svg className="w-4 h-4 fill-current group-hover:scale-110 transition duration-300" viewBox="0 0 24 24">
                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
              </svg>
            </a>
          </div>

        </div>

        {/* Нижняя копирайт-плашка с YAK.ads и инстаграмом */}
        <div className="pt-8 border-t border-zinc-900 flex flex-col sm:flex-row items-center justify-between text-[10px] text-zinc-600 gap-3">
          <p>© 2026 Azukita Market. Все права защищены.</p>
          <div className="flex items-center gap-2">
            <span>Made with</span>
            <a 
              href="https://www.instagram.com/yak.ads/" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="text-amber-400 font-medium hover:underline inline-flex items-center gap-1.5 group"
            >
              <span>YAK.ads</span>
              <span className="w-5 h-5 rounded-lg bg-zinc-900 border border-zinc-800 group-hover:border-pink-500/50 group-hover:bg-pink-500/10 flex items-center justify-center text-zinc-400 group-hover:text-pink-400 transition duration-300">
                <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                </svg>
              </span>
            </a>
          </div>
        </div>

        {/* Ссылки на основные разделы: помогают посетителям и поисковикам найти услуги агентства */}
        <nav aria-label="Разделы сайта" className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-left sm:text-center">
          {FOOTER_LINKS.map((col) => (
            <div key={col.title} className="space-y-2">
              <p className="text-zinc-200 font-medium uppercase tracking-wider text-[11px]">{col.title}</p>
              <ul className="space-y-1.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-zinc-500 hover:text-amber-400 transition">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div>
          <Link
            href="/rules"
            className="inline-block py-2 text-[11px] uppercase tracking-widest text-zinc-500 hover:text-amber-400 transition"
          >
            Правила и возможности сервиса
          </Link>
        </div>

      </div>
    </footer>
  )
}