'use client'

// Общие кусочки оформления планера: карточки, кнопки, кольцо прогресса.

export const inputCls =
  'w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50'
export const labelCls = 'block text-[10px] uppercase tracking-widest text-zinc-500 mb-2'
export const cardCls = 'rounded-3xl border border-zinc-800/80 bg-zinc-900/40'
export const btnPrimary =
  'inline-flex items-center justify-center px-6 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition'
export const btnGhost =
  'inline-flex items-center justify-center px-4 py-2 bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 rounded-full text-[11px] uppercase tracking-wider text-zinc-300 hover:text-amber-100 transition'
export const btnAmber =
  'inline-flex items-center justify-center px-4 py-2 bg-zinc-950 border border-amber-500/40 hover:border-amber-400 rounded-full text-[11px] uppercase tracking-wider text-amber-200 transition'
export const sectionTitle = 'text-[10px] uppercase tracking-[0.2em] text-zinc-500'

export function Ring({ value, size = 132, stroke = 8, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(39 39 42)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgb(245 158 11)"
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

export function Check({ done, onClick, disabled }: { done: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={done ? 'Отметить как невыполненную' : 'Отметить как выполненную'}
      className={`shrink-0 w-6 h-6 rounded-full border flex items-center justify-center transition ${
        done ? 'bg-amber-500 border-amber-500 text-zinc-950' : 'border-zinc-600 hover:border-amber-400 text-transparent'
      }`}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
        <path d="M2.5 6.2l2.3 2.3 4.7-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

export function Bar({ value }: { value: number }) {
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
      <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${v * 100}%` }} />
    </div>
  )
}
