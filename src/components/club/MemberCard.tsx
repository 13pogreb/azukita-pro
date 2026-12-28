'use client'

// Цифровая карта участника AZUKITA PRO: номер, имя, категория, срок и QR-код на публичную анкету.
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { formatDate, formatMemberNo, type Membership } from '@/lib/membership'
import Icon from '@/components/ui/Icon'

export default function MemberCard({
  id,
  name,
  category,
  avatar,
  membership,
}: {
  id: string
  name: string | null
  category: string | null
  avatar: string | null
  membership: Membership | null
}) {
  const [qr, setQr] = useState<string | null>(null)
  const [origin, setOrigin] = useState('https://azukita.pro')

  useEffect(() => {
    const url = `${window.location.origin}/specialist/${id}`
    QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: '#0a0a0a', light: '#fde68a' } })
      .then((d) => {
        setQr(d)
        setOrigin(window.location.host)
      })
      .catch(() => setQr(null))
  }, [id])

  return (
    <div className="relative w-full max-w-md aspect-[1.586] rounded-3xl overflow-hidden border border-amber-300/60 shadow-2xl shadow-amber-500/20 bg-[radial-gradient(circle_at_20%_10%,#3b2f12_0%,#141210_45%,#0a0a0a_100%)] p-5 md:p-6 flex flex-col justify-between">
      <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(115deg,transparent_40%,rgba(253,230,138,0.08)_50%,transparent_60%)]" />
      <div className="relative flex items-start justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-[0.35em] text-amber-200/80">Карта участника</div>
          <div className="text-xl md:text-2xl font-light tracking-wide text-amber-100 mt-1">AZUKITA PRO</div>
          <div className="text-[9px] uppercase tracking-[0.25em] text-amber-300/70 mt-0.5">Закрытый клуб</div>
        </div>
        <div className="text-right">
          <div className="text-2xl"><Icon name="crown" className="az-ii" /></div>
          <div className="font-mono text-sm text-amber-200 mt-1">{formatMemberNo(membership?.pro_number)}</div>
        </div>
      </div>
      <div className="relative flex items-end justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {avatar ? (
            <img src={avatar} alt="" className="w-12 h-12 rounded-full object-cover border-2 border-amber-300 shrink-0" />
          ) : null}
          <div className="min-w-0">
            <div className="text-base md:text-lg text-zinc-50 font-medium truncate">{name || 'Участник клуба'}</div>
            <div className="text-[10px] uppercase tracking-widest text-amber-300/90 truncate">{category || 'Специалист'}</div>
            <div className="text-[10px] text-zinc-400 mt-1">
              С {formatDate(membership?.pro_since)} · до {formatDate(membership?.pro_until)}
            </div>
          </div>
        </div>
        <div className="shrink-0 text-center">
          {qr ? (
            <img src={qr} alt="QR-код на анкету" className="w-20 h-20 md:w-24 md:h-24 rounded-lg" />
          ) : (
            <div className="w-20 h-20 md:w-24 md:h-24 rounded-lg bg-amber-200/20" />
          )}
          <div className="text-[8px] text-zinc-500 mt-1 truncate max-w-24">{origin}</div>
        </div>
      </div>
    </div>
  )
}
