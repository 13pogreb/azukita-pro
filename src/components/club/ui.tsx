'use client'

// Общие детали разделов «Топ» и «PRO-клуб» в кабинете.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import Icon, { IconText } from '@/components/ui/Icon'

// Текущий пользователь; гостя отправляем на вход
export function useRequireUser() {
  const state = useCurrentUser()
  useEffect(() => {
    if (!state.loading && !state.user) window.location.href = '/auth'
  }, [state.loading, state.user])
  return state
}

export function ClubPage({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="border-b border-zinc-800 pb-5">
          <h1 className="text-2xl font-light tracking-wide text-amber-100"><IconText text={title} /></h1>
          <p className="text-xs text-zinc-400 uppercase tracking-widest mt-1">{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
  )
}

export function Card({ children, gold = false, className = '' }: { children: React.ReactNode; gold?: boolean; className?: string }) {
  return (
    <section
      className={`rounded-3xl border p-5 md:p-7 space-y-4 ${
        gold
          ? 'border-amber-400/50 bg-gradient-to-br from-amber-500/15 via-zinc-900/80 to-zinc-900/60'
          : 'border-zinc-800 bg-zinc-900/60'
      } ${className}`}
    >
      {children}
    </section>
  )
}

export function CardTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">{children}</h2>
}

export function Loading({ text = 'Загрузка...' }: { text?: string }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">{text}</div>
  )
}

export function Benefit({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <li className="flex gap-3">
      <span className="text-xl leading-none pt-0.5 shrink-0"><IconText text={icon} /></span>
      <div>
        <div className="text-sm text-zinc-100 font-medium"><IconText text={title} /></div>
        <div className="text-xs text-zinc-400 leading-relaxed mt-0.5">{text}</div>
      </div>
    </li>
  )
}

export function MissingSql() {
  return (
    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
      Раздел ещё не включён в базе: администратору нужно один раз выполнить файл
      <code className="mx-1 text-amber-300">supabase/top-pro-club.sql</code> в Supabase.
    </div>
  )
}

export function ClubOnly() {
  return (
    <Card gold>
      <CardTitle><Icon name="crown" className="az-ii" /> Только для участников AZUKITA PRO</CardTitle>
      <p className="text-sm text-zinc-300 leading-relaxed">
        Этот раздел открыт участникам клуба. В клуб попадают только по личному приглашению AZUKITA, купить членство нельзя.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href="/dashboard/pro" className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition">
          О клубе
        </Link>
        <Link href="/pro" className="px-5 py-2.5 border border-zinc-700 hover:border-amber-500/60 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition">
          Страница AZUKITA PRO
        </Link>
      </div>
    </Card>
  )
}

type Stats = Record<string, number>
const PERIODS = [
  { key: '7', label: '7 дней' },
  { key: '30', label: '30 дней' },
  { key: '365', label: 'Год' },
]

// Статистика анкеты: просмотры, клики «Написать», заявки
export function StatsPanel() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState('30')

  useEffect(() => {
    getSupabase()
      .rpc('my_profile_stats')
      .then(({ data, error: e }: { data: Stats | null; error: { message: string } | null }) => {
        if (e) setError(e.message.includes('my_profile_stats') ? 'sql' : e.message)
        else setStats(data)
      })
  }, [])

  if (error === 'sql') return <MissingSql />
  if (error) return <p className="text-sm text-red-300">{error}</p>
  const n = (k: string) => (stats ? String(stats[`${k}_${period}`] ?? 0) : '…')

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriod(p.key)}
            className={`px-4 py-2 rounded-full text-[11px] uppercase tracking-wider border transition ${
              period === p.key ? 'bg-amber-500 text-zinc-950 border-amber-500 font-bold' : 'border-zinc-800 text-zinc-400 hover:border-amber-500/50'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        <StatTile value={n('views')} label="Просмотры анкеты" />
        <StatTile value={n('contacts')} label="Клики «Написать»" />
        <StatTile value={n('requests')} label="Заявки" />
      </div>
    </div>
  )
}

function StatTile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4">
      <div className="text-2xl md:text-3xl font-light text-amber-100 font-mono">{value}</div>
      <div className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">{label}</div>
    </div>
  )
}
