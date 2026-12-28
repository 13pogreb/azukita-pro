'use client'

// Кабинет специалиста → «Приводите своих клиентов»: личная ссылка и список приглашённых.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import { referralLink } from '@/lib/referrals'
import Icon from '@/components/ui/Icon'

type Invited = { client_id: string; full_name: string | null; created_at: string }

export default function ReferralCard({ specialistId }: { specialistId: string }) {
  const [origin, setOrigin] = useState('')
  const [invited, setInvited] = useState<Invited[] | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const load = async () => {
      setOrigin(window.location.origin)
      const { data, error } = await getSupabase().rpc('my_referred_clients')
      setInvited(error ? null : ((data || []) as Invited[]))
    }
    void load()
  }, [])

  const link = origin ? referralLink(specialistId, origin) : ''

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* браузер не дал скопировать: ссылку видно в поле */
    }
  }

  return (
    <section className="bg-zinc-900/60 border border-emerald-500/30 rounded-3xl p-5 md:p-8 space-y-5">
      <div className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <h2 className="text-sm uppercase tracking-[0.2em] text-emerald-300 font-medium"><Icon name="friends" className="az-ii" /> Приводите своих клиентов</h2>
        {invited && (
          <span className="text-xs px-3 py-1 bg-emerald-500/10 text-emerald-300 rounded-full border border-emerald-500/20 whitespace-nowrap">
            Пришли по ссылке: {invited.length}
          </span>
        )}
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed">
        Приводя клиента на сервис, вы освобождаетесь от комиссии с этого клиента, а он находит у нас других крутых и
        проверенных специалистов для своего праздника. Отправьте клиенту ссылку: если он зарегистрируется по ней,
        все его заявки вам будут <span className="text-emerald-300">без комиссии</span>.
      </p>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 font-mono"
        />
        <button
          type="button"
          onClick={copy}
          disabled={!link}
          className="px-5 py-3 rounded-2xl bg-emerald-500 text-zinc-950 text-sm font-medium hover:bg-emerald-400 transition disabled:opacity-50"
        >
          {copied ? 'Скопировано ✓' : 'Скопировать ссылку'}
        </button>
      </div>

      <ol className="text-sm text-zinc-300 space-y-1.5 list-decimal list-inside">
        <li>Отправьте ссылку клиенту в WhatsApp, Instagram или по почте.</li>
        <li>Клиент откроет вашу анкету с приглашением «Зарегистрироваться» и зарегистрируется за минуту.</li>
        <li>Он появится в списке ниже, а все его заявки вам пойдут без комиссии.</li>
      </ol>
      <p className="text-xs text-zinc-500">
        Откройте ссылку сами, чтобы увидеть, как её видит клиент. Вам она покажет вашу же анкету с подсказкой.
      </p>

      <div className="rounded-2xl border border-emerald-500/20 bg-zinc-950/60 p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="text-sm text-zinc-300">
          <span className="text-zinc-100"><Icon name="list" className="az-ii" /> Комната праздника</span> — причина для клиента зарегистрироваться: общие
          договорённости с галочками, сроки и напоминания в Telegram. Ссылка на комнату работает так же, как ваша личная.
        </div>
        <Link
          href="/rooms"
          className="shrink-0 px-4 py-2.5 rounded-2xl border border-emerald-500/40 text-emerald-300 text-sm hover:bg-emerald-500/10 transition text-center"
        >
          Открыть комнату
        </Link>
      </div>

      <ul className="text-xs text-zinc-400 space-y-1">
        <li>• Работает, только если клиент впервые регистрируется на сайте по вашей ссылке.</li>
        <li>• Клиент, который уже был на AZUKITA или нашёл вас в каталоге, остаётся клиентом сайта, комиссия 10%.</li>
        <li>• С другими специалистами ваш клиент работает на обычных условиях.</li>
      </ul>

      {invited && invited.length > 0 && (
        <ul className="space-y-2">
          {invited.map((c) => (
            <li
              key={c.client_id}
              className="bg-zinc-950 border border-zinc-800/80 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 text-sm"
            >
              <span className="text-zinc-200 truncate">{c.full_name || 'Клиент'}</span>
              <span className="text-xs text-zinc-500 whitespace-nowrap">
                с {new Date(c.created_at).toLocaleDateString('ru-RU')} · 0%
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
