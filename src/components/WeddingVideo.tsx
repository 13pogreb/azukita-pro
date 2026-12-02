'use client'

import { useEffect, useRef } from 'react'

// Лёгкое фоновое видео: без звука, по кругу, на телефонах играет внутри страницы.
// Если пользователь включил «уменьшить движение», показываем только постер.
export default function WeddingVideo({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      v.pause()
      v.removeAttribute('autoplay')
    }
  }, [])

  return (
    <video
      ref={ref}
      className={`absolute inset-0 w-full h-full object-cover ${className}`}
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      poster="/video/hero-poster.jpg"
      aria-hidden="true"
    >
      <source src="/video/hero.webm" type="video/webm" />
      <source src="/video/hero.mp4" type="video/mp4" />
    </video>
  )
}
