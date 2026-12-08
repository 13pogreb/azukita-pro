'use client'

// Блок «Уведомления на телефон» в настройках кабинета.
// Включает push-уведомления на этом устройстве: новые заявки, сообщения, статусы.
// На iPhone push работает только в установленном приложении (иконка на экране «Домой»).
import { useEffect, useState } from 'react'

type State = 'loading' | 'hidden' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on'

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

async function registration() {
  // В рабочей версии сайта service worker уже зарегистрирован, здесь просто берём его
  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
  return navigator.serviceWorker.ready
}

async function detectState(): Promise<State> {
  const res = await fetch('/api/push/subscribe', { cache: 'no-store' }).catch(() => null)
  const data = res?.ok ? await res.json().catch(() => null) : null
  if (!data?.available) return 'hidden'
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!supported) return isIos() && !isStandalone() ? 'ios-install' : 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration('/')
  const sub = await reg?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

export default function PushSettings() {
  const [state, setState] = useState<State>('loading')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    detectState()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState('hidden'))
    return () => {
      alive = false
    }
  }, [])

  const enable = async () => {
    setBusy(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off')
        return
      }
      const reg = await registration()
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      if (!key) throw new Error('no vapid key')
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }))
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      })
      if (!res.ok) throw new Error('save failed')
      setState('on')
    } catch (e) {
      console.error(e)
      alert('Не получилось включить уведомления. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  const disable = async () => {
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker.getRegistration('/')
      const sub = await reg?.pushManager.getSubscription()
      if (sub) {
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {})
        await sub.unsubscribe()
      }
      setState('off')
    } finally {
      setBusy(false)
    }
  }

  if (state === 'loading' || state === 'hidden') return null

  const text: Record<Exclude<State, 'loading' | 'hidden'>, string> = {
    on: 'Включено на этом устройстве. Уведомления о новых заявках, сообщениях и статусах приходят на экран, даже когда сайт закрыт.',
    off: 'Получайте уведомления о новых заявках и сообщениях прямо на экран телефона или компьютера, как из мессенджера.',
    denied:
      'Уведомления запрещены в настройках браузера. Разрешите их для azukita.pro в настройках телефона или браузера и обновите страницу.',
    'ios-install':
      'На iPhone уведомления работают в приложении AZUKITA. Нажмите «Поделиться», затем «На экран Домой», откройте AZUKITA с иконки и включите уведомления здесь.',
    unsupported: 'Этот браузер не поддерживает уведомления. Попробуйте Chrome, Safari или установите приложение AZUKITA.',
  }

  return (
    <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-6 md:p-8 backdrop-blur-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div className="space-y-1">
        <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Уведомления на телефон</h2>
        <p className="text-sm text-zinc-400">{text[state]}</p>
      </div>
      {state === 'on' && (
        <button
          type="button"
          onClick={disable}
          disabled={busy}
          className="shrink-0 px-5 py-2.5 bg-zinc-900 border border-zinc-700 hover:border-zinc-500 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition disabled:opacity-50"
        >
          Отключить
        </button>
      )}
      {state === 'off' && (
        <button
          type="button"
          onClick={enable}
          disabled={busy}
          className="shrink-0 px-5 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 rounded-full text-xs uppercase tracking-wider text-amber-300 transition disabled:opacity-50"
        >
          {busy ? 'Секунду…' : 'Включить уведомления'}
        </button>
      )}
    </section>
  )
}
