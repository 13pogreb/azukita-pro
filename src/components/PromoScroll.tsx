'use client'

import Link from 'next/link'
import { useState, useRef, useEffect } from 'react'
import { createBrowserClient } from '@supabase/ssr'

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
      <div className="w-full h-[110px] rounded-xl overflow-hidden bg-mist relative">
        <img
          src={promo.image_url}
          alt={promo.title}
          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
        />
      </div>

      {/* Текст */}
      <div className="space-y-0.5 mt-1.5">
        <h3 className="text-sm font-semibold text-ink group-hover:text-plum transition truncate">
          {promo.title}
        </h3>
        {promo.subtitle && (
          <p className="text-xs text-muted truncate">
            {promo.subtitle}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-1.5 border-t border-line text-[10px] text-muted uppercase tracking-wider">
        <span className="text-muted font-medium">Реклама</span>
        <span className="text-plum group-hover:translate-x-0.5 transition font-medium">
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
          <h2 className="text-xs uppercase tracking-[0.25em] text-plum font-semibold flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-plum animate-pulse"></span>
            Актуальные акции от партнеров
          </h2>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scroll('left')}
              className="w-7 h-7 rounded-full bg-white border border-line hover:border-ink/40 flex items-center justify-center text-ink transition text-xs active:scale-95"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              className="w-7 h-7 rounded-full bg-white border border-line hover:border-ink/40 flex items-center justify-center text-ink transition text-xs active:scale-95"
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
          className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth pb-5 pt-2 px-2 justify-start md:justify-center select-none"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {promos.map((promo) => {
            const cardClass =
              'min-w-[220px] max-w-[220px] h-[240px] bg-white hover:-translate-y-0.5 rounded-2xl overflow-hidden flex flex-col justify-between p-3 transition-all duration-300 group shadow-soft hover:shadow-soft-lg relative flex-shrink-0'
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