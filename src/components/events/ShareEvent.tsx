'use client'

import { useState } from 'react'

// «Поделиться»: системное меню телефона, Telegram, WhatsApp или копирование ссылки.
export default function ShareEvent({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, url })
        return
      } catch {
        // отменили — ничего страшного
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Скопируйте ссылку', url)
    }
  }
  const enc = encodeURIComponent
  const btn = 'px-4 py-2.5 rounded-full border border-zinc-800 hover:border-zinc-600 text-xs text-zinc-300 transition'
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={share} className={btn}>
        {copied ? '✓ Ссылка скопирована' : '🔗 Поделиться'}
      </button>
      <a className={btn} target="_blank" rel="noopener noreferrer" href={`https://t.me/share/url?url=${enc(url)}&text=${enc(title)}`}>
        Telegram
      </a>
      <a className={btn} target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${enc(`${title} ${url}`)}`}>
        WhatsApp
      </a>
    </div>
  )
}
