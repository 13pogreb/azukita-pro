'use client'

// Сканер билетов на входе: камера телефона администратора + ручной ввод кода.
// Зелёный — вход отмечен, красный — билет уже использован, чужой или не оплачен.
import { toast } from '@/components/ui/Toaster'
import Link from 'next/link'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import jsQR from 'jsqr'
import { useCurrentUser } from '@/lib/useCurrentUser'
import Icon from '@/components/ui/Icon'

interface Result {
  ok: boolean
  reason?: string
  code?: string
  name?: string | null
  type?: string
  seats?: number
  at?: string
  order?: string
  cash_due?: number
  order_tickets?: number
}

const eur = (c: number) => (c / 100).toLocaleString('ru-RU', { minimumFractionDigits: c % 100 ? 2 : 0 }) + ' €'

const REASONS: Record<string, string> = {
  not_found: 'Такого билета нет',
  other_event: 'Билет на другое мероприятие',
  used: 'Билет уже использован',
  refunded: 'Деньги за билет возвращены',
  cancelled: 'Заказ отменён',
  expired: 'Билет не оплачен',
  pending: 'Билет не оплачен',
}

function Scanner() {
  const eventId = useSearchParams().get('event') || ''
  const { loading, user } = useCurrentUser()
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const lastCode = useRef<{ code: string; at: number }>({ code: '', at: 0 })
  const busy = useRef(false)
  const [camera, setCamera] = useState<'off' | 'on' | 'error'>('off')
  const [result, setResult] = useState<Result | null>(null)
  const [manual, setManual] = useState('')
  const [count, setCount] = useState(0)
  const [paying, setPaying] = useState(false)

  async function cashPaid() {
    if (!result?.order || paying) return
    setPaying(true)
    try {
      const res = await fetch('/api/admin/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cash_paid', order: result.order }),
      })
      if (!res.ok) throw new Error()
      setResult({ ...result, cash_due: 0 })
      navigator.vibrate?.(120)
    } catch {
      toast('Не удалось отметить оплату. Проверьте интернет и нажмите ещё раз.', true)
    } finally {
      setPaying(false)
    }
  }

  const check = useCallback(
    async (raw: string) => {
      const code = raw.trim().toUpperCase()
      const now = Date.now()
      // Один и тот же QR в кадре не проверяем повторно 4 секунды
      if (busy.current || (code === lastCode.current.code && now - lastCode.current.at < 4000)) return
      lastCode.current = { code, at: now }
      busy.current = true
      try {
        const res = await fetch('/api/admin/tickets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'checkin', id: eventId, code }),
        })
        const d = (await res.json().catch(() => ({ ok: false, reason: 'error' }))) as Result
        setResult(d)
        if (d.ok) setCount((c) => c + (d.seats || 1))
        navigator.vibrate?.(d.ok ? 120 : [80, 60, 80, 60, 80])
      } catch {
        setResult({ ok: false, reason: 'Нет связи. Проверьте интернет.' })
      } finally {
        busy.current = false
      }
    },
    [eventId]
  )

  useEffect(() => {
    if (camera !== 'on') return
    let stream: MediaStream | null = null
    let raf = 0
    let stopped = false
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (stopped || !video.current) return
        video.current.srcObject = stream
        await video.current.play()
        const tick = () => {
          const v = video.current
          const c = canvas.current
          if (stopped || !v || !c) return
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            const w = 480
            const h = Math.round((v.videoHeight / v.videoWidth) * w) || 360
            c.width = w
            c.height = h
            const ctx = c.getContext('2d', { willReadFrequently: true })
            if (ctx) {
              ctx.drawImage(v, 0, 0, w, h)
              const img = ctx.getImageData(0, 0, w, h)
              const qr = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' })
              if (qr?.data && /^AZK-[A-Z0-9]{8}$/i.test(qr.data.trim())) check(qr.data)
            }
          }
          raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      } catch {
        setCamera('error')
      }
    })()
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [camera, check])

  if (loading) return null
  if (!user?.is_admin) return <p className="text-zinc-400">Только для администратора.</p>
  if (!eventId) return <p className="text-zinc-400">Откройте сканер из карточки мероприятия в «Билеты AZUKITA».</p>

  const due = result?.cash_due || 0
  const color = result ? (due > 0 && (result.ok || result.reason === 'used') ? 'bg-amber-500' : result.ok ? 'bg-emerald-600' : 'bg-red-600') : 'bg-zinc-900'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link href="/admin/tickets" className="text-xs text-zinc-400">← Билеты</Link>
        <span className="text-xs text-zinc-400">Прошли сейчас: <b className="text-emerald-300">{count}</b></span>
      </div>

      <div className="relative rounded-3xl overflow-hidden bg-black aspect-[3/4] max-h-[60vh] mx-auto">
        <video ref={video} playsInline muted className={`w-full h-full object-cover ${camera === 'on' ? '' : 'hidden'}`} />
        <canvas ref={canvas} className="hidden" />
        {camera !== 'on' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            {camera === 'error' && <p className="text-sm text-red-300">Нет доступа к камере. Разрешите камеру для сайта в настройках браузера или вводите код вручную.</p>}
            <button type="button" onClick={() => setCamera('on')} className="px-6 py-4 rounded-full bg-amber-500 text-zinc-950 font-bold text-sm uppercase tracking-wider">
              <Icon name="photo" className="az-ii" /> Включить камеру
            </button>
          </div>
        )}
        {camera === 'on' && <div className="absolute inset-[18%] border-4 border-white/70 rounded-3xl pointer-events-none" />}
      </div>

      <div className={`rounded-3xl p-5 text-center transition-colors ${color}`}>
        {!result && <p className="text-zinc-400 text-sm">Наведите камеру на QR-код билета</p>}
        {result && (
          <>
            <p className="text-3xl font-bold text-white">{result.ok ? '✓ ВХОД' : '✕ СТОП'}</p>
            <p className="text-white/90 mt-1">
              {result.ok ? `${result.type || ''}${result.seats && result.seats > 1 ? ` · ${result.seats} чел.` : ''}` : REASONS[result.reason || ''] || result.reason}
            </p>
            {result.name && <p className="text-white/80 text-sm">{result.name}</p>}
            {result.reason === 'used' && result.at && (
              <p className="text-white/80 text-sm">Вошли в {new Date(result.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })}</p>
            )}
            {result.code && <p className="text-white/60 text-xs font-mono mt-1">{result.code}</p>}
            {due > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-2xl font-bold text-zinc-950">💶 Взять {eur(due)} наличными</p>
                {result.order_tickets && result.order_tickets > 1 ? <p className="text-xs text-zinc-900">Сумма за весь заказ ({result.order_tickets} бил.)</p> : null}
                <button type="button" disabled={paying} onClick={cashPaid} className="w-full py-4 rounded-full bg-zinc-950 text-white font-bold text-sm uppercase tracking-wider">
                  {paying ? '…' : `Получил ${eur(due)}`}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          const v = manual.trim().toUpperCase()
          const code = v.startsWith('AZK-') ? v : 'AZK-' + v
          lastCode.current = { code: '', at: 0 }
          check(code)
          setManual('')
        }}
        className="flex gap-2"
      >
        <input
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          placeholder="Код вручную: AZK-XXXXXXXX"
          autoCapitalize="characters"
          className="flex-1 bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm font-mono text-zinc-200"
        />
        <button type="submit" className="px-5 rounded-2xl bg-zinc-800 text-zinc-100 text-sm">Проверить</button>
      </form>
    </div>
  )
}

export default function ScanPage() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 px-4 py-6">
      <div className="max-w-md mx-auto">
        <Suspense fallback={null}>
          <Scanner />
        </Suspense>
      </div>
    </main>
  )
}
