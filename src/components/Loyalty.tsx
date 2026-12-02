'use client'

import { useState } from 'react'
import {
  LOYALTY_PERCENTS,
  LOYALTY_SPEND_STATUSES,
  balancesBy,
  formatPoints,
  orderAmount,
  parseAmount,
  pointsText,
  type LoyaltyEntry,
  type LoyaltyProgram,
} from '@/lib/loyalty'

const sectionCls = 'bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-5'
const titleCls = 'text-sm uppercase tracking-[0.2em] text-amber-400 font-medium'

// ---------------------------------------------------------------------------
// Кабинет специалиста: участие в программе и процент
// ---------------------------------------------------------------------------
export function LoyaltySettings({
  program,
  entries,
  clientNames,
  onSave,
}: {
  program: LoyaltyProgram | null
  entries: LoyaltyEntry[] // движения баллов у этого специалиста
  clientNames: Record<string, string>
  onSave: (next: { enabled: boolean; percent: number }) => Promise<boolean>
}) {
  const [busy, setBusy] = useState(false)
  const enabled = Boolean(program?.enabled)
  const percent = program?.percent ?? 5

  const save = async (next: { enabled: boolean; percent: number }) => {
    setBusy(true)
    await onSave(next)
    setBusy(false)
  }

  const clients = balancesBy(entries, 'client')
  const earned = clients.reduce((s, c) => s + c.earned, 0)
  const spent = clients.reduce((s, c) => s + c.spent, 0)
  const withBalance = clients.filter((c) => c.balance > 0)

  return (
    <section className={sectionCls}>
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="space-y-2">
          <h2 className={titleCls}>💎 Программа лояльности</h2>
          <p className="text-sm text-zinc-400 max-w-xl">
            Клиенты получают баллы за каждый выполненный заказ у вас и тратят их только у вас.
            1 балл = 1 € скидки. Скидку оплачиваете вы, комиссия сайта считается от суммы после скидки.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => save({ enabled: !enabled, percent })}
          className={
            'shrink-0 px-5 py-2.5 rounded-full text-xs uppercase tracking-wider transition disabled:opacity-50 border ' +
            (enabled
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
              : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-amber-500')
          }
        >
          {enabled ? '✓ Я участник программы' : 'Стать участником'}
        </button>
      </div>

      <div className="space-y-2">
        <div className="text-xs uppercase tracking-wider text-zinc-400">
          Сколько процентов от заказа возвращать баллами
        </div>
        <div className="flex flex-wrap gap-2">
          {LOYALTY_PERCENTS.map((p) => (
            <button
              key={p}
              type="button"
              disabled={busy}
              onClick={() => save({ enabled, percent: p })}
              className={
                'min-w-14 px-4 py-2.5 rounded-xl text-sm font-medium border transition disabled:opacity-50 ' +
                (p === percent
                  ? 'bg-amber-400 text-zinc-950 border-amber-400'
                  : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/60')
              }
            >
              {p}%
            </button>
          ))}
        </div>
        <p className="text-xs text-zinc-500">
          {enabled
            ? `Сейчас: заказ на 500 € принесёт клиенту ${formatPoints((500 * percent) / 100)} € баллами. На вашей странице виден значок «Баллы ${percent}%».`
            : 'Программа выключена: новые баллы не начисляются. Уже накопленные клиентами баллы у вас можно потратить.'}
        </p>
      </div>

      {clients.length > 0 && (
        <div className="border-t border-zinc-800 pt-4 space-y-3">
          <div className="grid grid-cols-3 gap-3 text-center">
            <Stat label="Клиентов с баллами" value={String(withBalance.length)} />
            <Stat label="Начислено" value={`${formatPoints(earned)} €`} />
            <Stat label="Потрачено" value={`${formatPoints(spent)} €`} />
          </div>
          {withBalance.length > 0 && (
            <ul className="divide-y divide-zinc-800/80 text-sm">
              {withBalance.slice(0, 10).map((c) => (
                <li key={c.counterpartId} className="flex justify-between gap-3 py-2">
                  <span className="text-zinc-300 truncate">{clientNames[c.counterpartId] || 'Клиент'}</span>
                  <span className="text-amber-200 whitespace-nowrap">{pointsText(c.balance)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-2xl px-2 py-3">
      <div className="text-amber-100 text-base">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-zinc-500 mt-1">{label}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Кабинет клиента: мои баллы по специалистам
// ---------------------------------------------------------------------------
export function MyPoints({
  entries,
  specialistNames,
  programs,
  telegramHint,
}: {
  entries: LoyaltyEntry[] // движения баллов, где я клиент
  specialistNames: Record<string, string>
  programs: Record<string, LoyaltyProgram>
  telegramHint: boolean
}) {
  const balances = balancesBy(entries, 'specialist')
  const total = balances.reduce((s, b) => s + b.balance, 0)

  return (
    <section className={sectionCls}>
      <div className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <h2 className={titleCls}>💎 Мои баллы</h2>
        <span className="text-xs px-3 py-1 bg-amber-500/10 text-amber-300 rounded-full border border-amber-500/20 whitespace-nowrap">
          Всего: {formatPoints(total)} €
        </span>
      </div>

      {balances.length === 0 ? (
        <p className="text-sm text-zinc-400">
          Баллы начисляются за выполненные заказы у специалистов со значком «💎 Баллы». 1 балл = 1 € скидки
          на следующий заказ у того же специалиста.
        </p>
      ) : (
        <ul className="space-y-2">
          {balances.map((b) => {
            const p = programs[b.counterpartId]
            return (
              <li
                key={b.counterpartId}
                className="bg-zinc-950 border border-zinc-800/80 rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <a
                    href={`/specialist/${b.counterpartId}`}
                    className="text-amber-100 hover:text-amber-300 truncate block"
                  >
                    {specialistNames[b.counterpartId] || 'Специалист'}
                  </a>
                  <div className="text-[11px] text-zinc-500">
                    Получено {formatPoints(b.earned)} · потрачено {formatPoints(b.spent)}
                    {p?.enabled ? ` · начисляет ${p.percent}%` : ''}
                  </div>
                </div>
                <div className="text-right whitespace-nowrap">
                  <div className="text-lg text-amber-200">{formatPoints(b.balance)}</div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">= {formatPoints(b.balance)} €</div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <p className="text-xs text-zinc-500">
        Чтобы потратить баллы, откройте заявку у этого специалиста ниже и нажмите «Списать баллы».
        {telegramHint && ' Баланс можно смотреть и в Telegram: кнопка «💎 Мои баллы» в нашем боте.'}
      </p>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Заявка: списание баллов (клиент) и скидка (обе стороны)
// ---------------------------------------------------------------------------
export function RequestPoints({
  req,
  iAmSpecialist,
  available,
  onApply,
}: {
  req: { id: string; status: string; offered_price: string | null; budget: string | null; loyalty_discount?: number | string | null }
  iAmSpecialist: boolean
  available: number // баланс у специалиста + уже списанное в этой заявке
  onApply: (points: number) => Promise<boolean>
}) {
  const discount = Number(req.loyalty_discount || 0)
  const amount = orderAmount(req)
  const canSpend = !iAmSpecialist && LOYALTY_SPEND_STATUSES.includes(req.status || 'new')
  const maxPoints = Math.max(0, Math.min(available, amount ?? Infinity))
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)

  if (discount <= 0 && !(canSpend && available > 0)) return null

  const toPay = amount != null ? Math.max(amount - discount, 0) : null

  const apply = async (points: number) => {
    setBusy(true)
    const ok = await onApply(points)
    setBusy(false)
    if (ok) setValue('')
  }

  return (
    <div className="border-t border-zinc-800/80 pt-3 space-y-2">
      {discount > 0 && (
        <div className="text-xs text-amber-200">
          💎 {iAmSpecialist ? 'Клиент списал' : 'Списано'} {pointsText(discount)}: скидка −{formatPoints(discount)} €
          {toPay != null && (
            <span className="text-zinc-400"> · к оплате {formatPoints(toPay)} €</span>
          )}
        </div>
      )}
      {canSpend && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <span className="text-xs text-zinc-400">
            Доступно у этого специалиста: <span className="text-amber-200">{pointsText(available)}</span>
          </span>
          <div className="flex gap-2 sm:ml-auto">
            <input
              type="text"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={`до ${formatPoints(maxPoints)}`}
              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none w-28"
            />
            <button
              type="button"
              disabled={busy || maxPoints <= 0}
              onClick={() => {
                const n = parseAmount(value || String(maxPoints))
                if (!n || n <= 0) return
                apply(Math.min(n, maxPoints))
              }}
              className="px-4 py-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs rounded-xl transition disabled:opacity-50 whitespace-nowrap"
            >
              {discount > 0 ? 'Изменить' : 'Списать баллы'}
            </button>
            {discount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => apply(0)}
                className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 text-xs rounded-xl transition disabled:opacity-50 whitespace-nowrap"
              >
                Вернуть
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Значок на странице специалиста
// ---------------------------------------------------------------------------
export function LoyaltyBadge({ percent }: { percent: number }) {
  return (
    <span
      title={`Программа лояльности: ${percent}% от каждого заказа возвращается баллами. 1 балл = 1 € скидки у этого специалиста.`}
      className="inline-flex items-center gap-1 text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30"
    >
      💰 {percent}% кэшбэк
    </span>
  )
}

// ---------------------------------------------------------------------------
// Кэшбэк: так программа лояльности называется для клиентов на публичных страницах
// ---------------------------------------------------------------------------

// Маленький значок в карточке каталога (размером как «✓ Проверен»)
export function CashbackBadge({ percent }: { percent: number }) {
  return (
    <span
      title={`Кэшбэк ${percent}%: вернётся баллами на следующий заказ у этого специалиста. 1 балл = 1 €.`}
      className="bg-amber-500/15 text-amber-300 text-[10px] px-2.5 py-0.5 rounded-full border border-amber-500/40 inline-flex items-center gap-1 whitespace-nowrap shadow-sm font-medium"
    >
      💰 {percent}% кэшбэк
    </span>
  )
}

// Баннер на главной под шапкой
export function CashbackBanner({ maxPercent, onShowCashback }: { maxPercent: number; onShowCashback?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="rounded-3xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-zinc-900/70 to-zinc-900/40 px-6 py-6 md:px-10">
      <div className="flex flex-col md:flex-row items-center justify-between gap-5">
        <div className="text-center md:text-left">
          <div className="text-lg md:text-xl font-light text-amber-100">
            💰 Кэшбэк до {maxPercent}% у специалистов AZUKITA
          </div>
          <p className="text-sm text-zinc-400 mt-1">Заказывайте снова и платите меньше.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
          >
            {open ? 'Скрыть' : 'Как это работает'}
          </button>
          {onShowCashback && (
            <button
              type="button"
              onClick={onShowCashback}
              className="px-6 py-3 bg-zinc-950/80 border border-amber-500/40 hover:border-amber-400 text-amber-100 rounded-full text-xs uppercase tracking-wider transition"
            >
              Кто даёт кэшбэк
            </button>
          )}
        </div>
      </div>
      {open && (
        <ol className="grid gap-3 md:grid-cols-3 mt-5 text-sm">
          {[
            ['1', 'Выберите специалиста со значком «💰 кэшбэк»', 'Процент указан в карточке: от 1 до 20%.'],
            ['2', 'Закажите и проведите праздник', 'Когда специалист отметит заказ выполненным, кэшбэк придёт баллами. 1 балл = 1 €.'],
            ['3', 'Платите меньше в следующий раз', 'Потратьте баллы на новый заказ у того же специалиста. Баланс — в кабинете и в Telegram.'],
          ].map(([n, title, text]) => (
            <li key={n} className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 flex gap-3">
              <span className="w-7 h-7 shrink-0 rounded-full bg-amber-500 text-zinc-950 font-bold flex items-center justify-center text-xs">
                {n}
              </span>
              <span>
                <span className="block text-amber-100">{title}</span>
                <span className="block text-zinc-400 text-xs mt-1 leading-relaxed">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

// Блок на странице специалиста: «Закажете за 400 € и получите 80 € на следующий заказ»
export function CashbackBlock({ percent, price }: { percent: number; price: string | null }) {
  const example = parseAmount(price) || 500
  const back = (example * percent) / 100
  return (
    <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-zinc-950 to-zinc-950 p-4 md:p-5 space-y-3">
      <div className="flex items-start gap-3">
        <span className="text-2xl leading-none">💰</span>
        <div>
          <div className="text-amber-200 font-medium">Кэшбэк {percent}% у этого специалиста</div>
          <div className="text-sm text-zinc-300 mt-0.5">
            С каждого заказа на любую сумму {percent}% вернётся вам баллами на следующий заказ.
          </div>
          <div className="text-xs text-zinc-400 mt-1">
            Например: заказ за {formatPoints(example)} € →{' '}
            <span className="text-amber-300 font-semibold">{formatPoints(back)} €</span> на следующий заказ.
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {['Любая сумма заказа', '1 балл = 1 €', 'Начисляется после заказа', 'Видно в Telegram'].map((t) => (
          <span key={t} className="text-[11px] px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300">
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}
