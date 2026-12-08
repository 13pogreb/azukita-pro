'use client'

import Link from 'next/link'
import { useState, useRef, useEffect } from 'react'
import { createBrowserClient } from '@/lib/supabaseBrowser'

interface PromoItem {
  id: string
  title: string
  subtitle?: string | null
  image_url: string
  link_url?: string | null
  is_active?: boolean
  sort_order?: number
}

export default function PromoScroll() {
  const [promos, setPromos] = useState<PromoItem[]>([])
  const scrollRef = useRef<HTMLDivElement>(null)
  const [isPaused, setIsPaused] = useState(false)

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  useEffect(() => {
    const fetchPromos = async () => {
      const { data } = await supabase
        .from('promos')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })

      setPromos((data as PromoItem[]) || [])
    }

    fetchPromos()
  }, [])

  // Автопрокрутка по одной карточке
  useEffect(() => {
    if (isPaused || promos.length === 0) return

    const timer = setInterval(() => {
      if (scrollRef.current) {
        const container = scrollRef.current
        const cardWidth = 232 // Ширина карточки (220px) + отступ (12px)
        const maxScrollLeft = container.scrollWidth - container.clientWidth

        if (container.scrollLeft >= maxScrollLeft - 10) {
          container.scrollTo({ left: 0, behavior: 'smooth' })
        } else {
          container.scrollBy({ left: cardWidth, behavior: 'smooth' })
        }
      }
    }, 3000)

    return () => clearInterval(timer)
  }, [isPaused, promos])

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const cardWidth = 232
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -cardWidth : cardWidth,
        behavior: 'smooth'
      })
    }
  }

  if (promos.length === 0) return null

  const renderCardContent = (promo: PromoItem) => (
    <>
      {/* Картинка */}
      <div className="w-full h-[110px] rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800/60 relative">
        <img
          src={promo.image_url}
          alt={promo.title}
          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
        />
      </div>

      {/* Текст */}
      <div className="space-y-0.5 mt-1.5">
        <h3 className="text-xs font-medium text-zinc-100 group-hover:text-amber-400 transition truncate">
          {promo.title}
        </h3>
        {promo.subtitle && (
          <p className="text-[10px] text-zinc-400 font-light truncate">
            {promo.subtitle}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-1.5 border-t border-zinc-800/40 text-[9px] text-zinc-500 uppercase tracking-wider">
        <span className="text-amber-500/80 font-medium">Реклама</span>
        <span className="text-amber-400 group-hover:translate-x-0.5 transition font-medium">
          Подробнее →
        </span>
      </div>
    </>
  )

  return (
    <section className="w-full py-6 flex flex-col items-center justify-center relative">
      <div className="w-full max-w-4xl mx-auto space-y-3 px-4">

        {/* Шапка секции по центру */}
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] uppercase tracking-[0.25em] text-amber-400 font-medium flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
            Актуальные акции от партнеров
          </h2>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scroll('left')}
              className="w-10 h-10 md:w-7 md:h-7 rounded-full bg-zinc-900 border border-zinc-800 hover:border-amber-500/50 flex items-center justify-center text-zinc-300 transition text-xs active:scale-95 shadow-md"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              className="w-10 h-10 md:w-7 md:h-7 rounded-full bg-zinc-900 border border-zinc-800 hover:border-amber-500/50 flex items-center justify-center text-zinc-300 transition text-xs active:scale-95 shadow-md"
            >
              →
            </button>
          </div>
        </div>

        {/* Центрированный скролл-контейнер */}
        <div
          ref={scrollRef}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth pb-3 pt-1 px-1 justify-start md:justify-center select-none"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {promos.map((promo) => {
            const cardClass =
              'min-w-[220px] max-w-[220px] h-[240px] bg-zinc-900/60 border border-zinc-800/80 hover:border-amber-500/50 rounded-2xl overflow-hidden flex flex-col justify-between p-3 transition-all duration-300 group shadow-lg relative flex-shrink-0'
            const targetUrl = promo.link_url?.trim()

            if (!targetUrl || targetUrl === '#') {
              return (
                <div key={promo.id} className={cardClass}>
                  {renderCardContent(promo)}
                </div>
              )
            }

            if (targetUrl.startsWith('/')) {
              return (
                <Link key={promo.id} href={targetUrl} className={cardClass}>
                  {renderCardContent(promo)}
                </Link>
              )
            }

            return (
              <a
                key={promo.id}
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cardClass}
              >
                {renderCardContent(promo)}
              </a>
            )
          })}
        </div>

      </div>
    </section>
  )
}