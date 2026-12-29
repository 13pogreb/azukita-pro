'use client'

// Делает сайт приложением (PWA):
// 1. Регистрирует service worker (/sw.js).
// 2. Показывает плашку «Установить AZUKITA» на телефоне:
//    на Android в Chrome — кнопка, которая сразу ставит приложение;
//    на Android в других браузерах — подсказка «Меню ⋮ → Установить приложение»;
//    на iPhone — подсказка «Поделиться → На экран Домой» (Apple не даёт кнопку).
// Если человек закрыл плашку, не показываем её 30 дней.
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'azukita-install-dismissed'
const DISMISS_DAYS = 30
const SHOW_DELAY_MS = 4000
// На этих страницах человек занят делом, плашка помешает
const HIDDEN_ON = ['/auth', '/pay', '/admin', '/tenders', '/planner', '/specialist/', '/events/new', '/restaurant/join', '/es', '/en', '/wedding/es', '/wedding/en']

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIos() {
  const ua = navigator.userAgent
  const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return /iphone|ipad|ipod/i.test(ua) || iPadOs
}

function isAndroid() {
  return /android/i.test(navigator.userAgent)
}

function recentlyDismissed() {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0)
    return Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

export default function InstallApp() {
  const pathname = usePathname() || '/'
  const [mode, setMode] = useState<'none' | 'android' | 'android-manual' | 'ios'>('none')
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {})
    }

    if (isStandalone() || recentlyDismissed()) return

    let timer: ReturnType<typeof setTimeout> | undefined
    let gotPrompt = false
    const onPrompt = (e: Event) => {
      e.preventDefault()
      gotPrompt = true
      setDeferred(e as BeforeInstallPromptEvent)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => setMode('android'), SHOW_DELAY_MS)
    }
    const onInstalled = () => setMode('none')
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)

    // В Safari на iPhone события beforeinstallprompt нет, показываем подсказку сами
    if (isIos()) timer = setTimeout(() => setMode('ios'), SHOW_DELAY_MS)
    // Android без кнопки установки (Samsung Internet, Firefox или Chrome ещё не готов):
    // объясняем, где в меню браузера пункт «Установить»
    else if (isAndroid())
      timer = setTimeout(() => {
        if (!gotPrompt) setMode('android-manual')
      }, SHOW_DELAY_MS + 2000)

    return () => {
      if (timer) clearTimeout(timer)
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (mode === 'none' || HIDDEN_ON.some((p) => pathname.startsWith(p))) return null

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {}
    setMode('none')
  }

  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    setDeferred(null)
    if (outcome === 'accepted') setMode('none')
    else dismiss()
  }

  // z-40: окна с формами (z-50) всегда открываются поверх плашки
  return (
    <div
      role="dialog"
      aria-label="Установить приложение AZUKITA"
      className="az-above-nav fixed inset-x-3 bottom-3 z-40 md:hidden rounded-2xl border border-amber-500/30 bg-zinc-900/95 backdrop-blur p-4 shadow-2xl"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="w-11 h-11 rounded-xl shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-amber-200">Установите AZUKITA на телефон</p>
          {mode === 'android' && (
            <p className="text-xs text-zinc-400 mt-1">Заявки и чат в одно касание, без браузера.</p>
          )}
          {mode === 'android-manual' && (
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Откройте меню браузера <span className="text-zinc-200">⋮</span> и выберите{' '}
              <span className="text-zinc-200">«Установить приложение»</span> или{' '}
              <span className="text-zinc-200">«Добавить на главный экран»</span>.
            </p>
          )}
          {mode === 'ios' && (
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Нажмите значок <span className="text-zinc-200">«Поделиться»</span>{' '}
              <svg aria-hidden viewBox="0 0 24 24" className="inline w-4 h-4 -mt-0.5 text-sky-400" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
              </svg>{' '}
              в Safari (если его не видно, сначала нажмите <span className="text-zinc-200">«•••»</span>), затем{' '}
              <span className="text-zinc-200">«На экран Домой»</span>.
            </p>
          )}
        </div>
        <button onClick={dismiss} aria-label="Закрыть" className="text-zinc-500 hover:text-zinc-300 text-xl leading-none -mt-1">
          ×
        </button>
      </div>
      {mode === 'android' && (
        <button
          onClick={install}
          className="mt-3 w-full rounded-full bg-amber-500 text-black text-sm font-semibold py-2.5 hover:bg-amber-400 transition"
        >
          Установить
        </button>
      )}
    </div>
  )
}
