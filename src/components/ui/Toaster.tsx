'use client'

// Короткое сообщение внизу экрана после действия: тёмное «Сохранено», красное при ошибке.
// Вызывается из любого места: toast('Сохранено') или toast('Не удалось сохранить', true).
import { useEffect, useState } from 'react'

const EVENT = 'azukita-toast'
type ToastData = { text: string; bad: boolean; id: number }

// Сообщение должно пережить переход на другую страницу, поэтому на несколько секунд запоминаем его.
const STORE = 'azukita-toast'

export function toast(text: string, bad = false) {
  try {
    sessionStorage.setItem(STORE, JSON.stringify({ text, bad, id: Date.now() }))
  } catch {}
  window.dispatchEvent(new CustomEvent<ToastData>(EVENT, { detail: { text, bad, id: Date.now() } }))
}

export default function Toaster() {
  const [data, setData] = useState<ToastData | null>(null)

  useEffect(() => {
    const onToast = (e: Event) => setData((e as CustomEvent<ToastData>).detail)
    window.addEventListener(EVENT, onToast)
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null') as ToastData | null
        if (saved && Date.now() - saved.id < 5000) setData(saved)
      } catch {}
    }, 0)
    return () => {
      clearTimeout(t)
      window.removeEventListener(EVENT, onToast)
    }
  }, [])

  const close = () => {
    try {
      sessionStorage.removeItem(STORE)
    } catch {}
    setData(null)
  }

  useEffect(() => {
    if (!data) return
    // Длинный текст показываем дольше, чтобы его успели прочитать
    const t = setTimeout(() => setData(null), Math.min(10000, Math.max(3000, data.text.length * 70)))
    return () => clearTimeout(t)
  }, [data])

  return (
    <div aria-live={data?.bad ? 'assertive' : 'polite'} className="az-toast-area">
      {data && (
        <button key={data.id} type="button" onClick={close} className={`az-toast ${data.bad ? 'is-bad' : ''}`}>
          {data.text}
        </button>
      )}
    </div>
  )
}
