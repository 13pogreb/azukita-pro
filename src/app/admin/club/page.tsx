'use client'

// Админка → Топ и PRO: включить Топ с датой окончания, пригласить в PRO, ссылка на Telegram клуба,
// пометить тендер как закрытый проект. Все изменения идут через функции базы (supabase/top-pro-club.sql).
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import {
  PRO_FREE_MONTHS,
  fetchMemberships,
  formatDate,
  formatMemberNo,
  hasPaidTop,
  isPro,
  type MembershipMap,
} from '@/lib/membership'
import { formatEuro, formatEventDate, effectiveStatus, type Tender } from '@/lib/tenders'
import Icon from '@/components/ui/Icon'

interface Spec {
  id: string
  full_name: string | null
  category: string | null
  avatar_url: string | null
  moderation_status: string | null
}

const btn = 'px-3 py-1.5 text-xs rounded-xl transition whitespace-nowrap'
const addMonths = (base: Date, months: number) => {
  const d = new Date(base)
  d.setMonth(d.getMonth() + months)
  return d
}
// Продление считаем от текущей даты окончания, если она ещё не прошла
const extendFrom = (until: string | null | undefined) => {
  const now = new Date()
  return until && new Date(until) > now ? new Date(until) : now
}

export default function AdminClubPage() {
  const { loading, user } = useCurrentUser()
  const [specs, setSpecs] = useState<Spec[]>([])
  const [memberships, setMemberships] = useState<MembershipMap>({})
  const [tenders, setTenders] = useState<Tender[]>([])
  const [telegram, setTelegram] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [customDate, setCustomDate] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    const db = getSupabase()
    const [{ data: profs }, m, { data: settings, error: sErr }, { data: t }] = await Promise.all([
      db
        .from('profiles')
        .select('id, full_name, category, avatar_url, moderation_status')
        .eq('role', 'specialist')
        .order('full_name'),
      fetchMemberships(db),
      db.from('club_settings').select('telegram_url').maybeSingle(),
      db.from('quick_tenders').select('*').eq('status', 'open').order('created_at', { ascending: false }).limit(30),
    ])
    setSpecs((profs || []) as Spec[])
    setMemberships(m)
    if (sErr) setError('Таблицы клуба ещё нет: запустите supabase/top-pro-club.sql в Supabase SQL Editor.')
    setTelegram(settings?.telegram_url || '')
    setTenders(((t || []) as Tender[]).filter((x) => effectiveStatus(x) === 'open'))
  }, [])

  useEffect(() => {
    if (user?.is_admin) void Promise.resolve().then(load)
  }, [user, load])

  if (loading) return <Center text="Загрузка..." />
  if (!user?.is_admin) return <Center text="Только для администратора" />

  const run = async (key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(key)
    setError('')
    setMessage('')
    const { error: e } = await fn()
    setBusy(null)
    if (e) return setError(e.message)
    setMessage(ok)
    await load()
  }

  const db = getSupabase()
  const setTop = (s: Spec, until: Date | null, plan: string | null) =>
    run(
      `top-${s.id}`,
      () => db.rpc('admin_set_top', { p_id: s.id, p_until: until ? until.toISOString() : null, p_plan: plan }),
      until ? `Топ для «${s.full_name}» включён до ${formatDate(until.toISOString())}` : `Топ для «${s.full_name}» снят`
    )
  const setPro = (s: Spec, until: Date | null) =>
    run(
      `pro-${s.id}`,
      () => db.rpc('admin_set_pro', { p_id: s.id, p_until: until ? until.toISOString() : null }),
      until ? `«${s.full_name}» в AZUKITA PRO до ${formatDate(until.toISOString())}` : `«${s.full_name}» исключён из клуба`
    )

  const q = query.trim().toLowerCase()
  const list = specs
    .filter((s) => !q || s.full_name?.toLowerCase().includes(q) || s.category?.toLowerCase().includes(q))
    .sort((a, b) => Number(isPro(memberships[b.id])) - Number(isPro(memberships[a.id])))
  const proCount = specs.filter((s) => isPro(memberships[s.id])).length
  const topCount = specs.filter((s) => hasPaidTop(memberships[s.id])).length

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 px-4 py-6 md:p-12">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800 pb-6">
          <div>
            <h1 className="text-2xl font-light tracking-wide text-amber-100">Топ и AZUKITA PRO</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
              В клубе: {proCount} · Купленный Топ: {topCount}
            </p>
          </div>
          <Link href="/admin" className="px-5 py-2.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition self-start">
            ← Админка
          </Link>
        </div>

        {error && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
        {message && <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{message}</div>}

        {/* Подсказка */}
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 text-xs text-zinc-400 leading-relaxed space-y-1">
          <p>
            <b className="text-amber-200"><Icon name="task" className="az-ii" /> Топ</b> — только за деньги: 10 € в месяц или 100 € в год. После оплаты нажмите «+1 месяц» или
            «+1 год». Топ сам отключится в дату окончания, продление считается от текущей даты окончания.
          </p>
          <p>
            <b className="text-amber-200"><Icon name="crown" className="az-ii" /> PRO</b> — только по приглашению, первый год бесплатно. Топ входит в PRO. Номер участника
            выдаётся один раз и остаётся за человеком.
          </p>
        </section>

        {/* Telegram */}
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 md:p-7 space-y-3">
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">Ссылка на закрытый Telegram клуба</h2>
          <p className="text-xs text-zinc-500">Видят только участники PRO в разделе «PRO-клуб». Когда кто-то выходит из клуба, удалите его из группы в Telegram вручную.</p>
          <form
            className="flex flex-col md:flex-row gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              run(
                'telegram',
                () => db.from('club_settings').update({ telegram_url: telegram.trim() || null, updated_at: new Date().toISOString() }).eq('id', true),
                'Ссылка на Telegram сохранена'
              )
            }}
          >
            <input
              value={telegram}
              onChange={(e) => setTelegram(e.target.value)}
              placeholder="https://t.me/+..."
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-full px-5 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50"
            />
            <button type="submit" disabled={busy === 'telegram'} className="px-6 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider">
              Сохранить
            </button>
          </form>
        </section>

        {/* Специалисты */}
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 md:p-7 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">Специалисты</h2>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск"
              className="bg-zinc-950 border border-zinc-800 rounded-full px-4 py-2 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50"
            />
          </div>
          <div className="divide-y divide-zinc-800/70">
            {list.map((s) => {
              const m = memberships[s.id]
              const pro = isPro(m)
              const paidTop = hasPaidTop(m)
              return (
                <div key={s.id} className="py-4 grid lg:grid-cols-[1.2fr_1fr_1fr] gap-4 items-start">
                  <div className="flex items-center gap-3 min-w-0">
                    {s.avatar_url ? (
                      <img src={s.avatar_url} alt="" className={`w-11 h-11 rounded-full object-cover shrink-0 ${pro ? 'border-2 border-amber-300' : 'border border-zinc-700'}`} />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-zinc-800 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm text-amber-100 font-medium truncate">{s.full_name || 'Без имени'}</div>
                      <div className="text-[10px] uppercase tracking-wider text-zinc-500 truncate">{s.category || '—'}</div>
                      {s.moderation_status !== 'approved' && (
                        <div className="text-[10px] text-amber-400 mt-0.5">Анкета не одобрена — в каталоге не видна</div>
                      )}
                    </div>
                  </div>

                  {/* Топ */}
                  <div className="space-y-2">
                    <div className="text-xs text-zinc-400">
                      <Icon name="task" className="az-ii" /> Топ:{' '}
                      {pro ? (
                        <span className="text-amber-200">входит в PRO</span>
                      ) : paidTop ? (
                        <span className="text-amber-200">до {formatDate(m?.top_until)}</span>
                      ) : (
                        <span className="text-zinc-600">нет</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" disabled={!!busy} onClick={() => setTop(s, addMonths(extendFrom(m?.top_until), 1), 'month')} className={`${btn} bg-zinc-800 hover:bg-zinc-700`}>
                        +1 месяц
                      </button>
                      <button type="button" disabled={!!busy} onClick={() => setTop(s, addMonths(extendFrom(m?.top_until), 12), 'year')} className={`${btn} bg-zinc-800 hover:bg-zinc-700`}>
                        +1 год
                      </button>
                      <input
                        type="date"
                        value={customDate[s.id] || ''}
                        onChange={(e) => setCustomDate({ ...customDate, [s.id]: e.target.value })}
                        className="bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-1 text-xs text-zinc-300"
                        aria-label="Топ до даты"
                      />
                      {customDate[s.id] && (
                        <button
                          type="button"
                          disabled={!!busy}
                          onClick={() => setTop(s, new Date(`${customDate[s.id]}T23:59:59`), 'other')}
                          className={`${btn} bg-amber-500/20 text-amber-200 hover:bg-amber-500/30`}
                        >
                          До даты
                        </button>
                      )}
                      {paidTop && (
                        <button type="button" disabled={!!busy} onClick={() => confirm('Снять Топ?') && setTop(s, null, null)} className={`${btn} text-red-300 hover:bg-red-500/10`}>
                          Снять
                        </button>
                      )}
                    </div>
                  </div>

                  {/* PRO */}
                  <div className="space-y-2">
                    <div className="text-xs text-zinc-400">
                      <Icon name="crown" className="az-ii" /> PRO:{' '}
                      {pro ? (
                        <span className="text-amber-200">
                          {formatMemberNo(m?.pro_number)} · до {formatDate(m?.pro_until)}
                        </span>
                      ) : (
                        <span className="text-zinc-600">нет</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {pro ? (
                        <>
                          <button type="button" disabled={!!busy} onClick={() => setPro(s, addMonths(extendFrom(m?.pro_until), 12))} className={`${btn} bg-zinc-800 hover:bg-zinc-700`}>
                            Продлить на год
                          </button>
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => confirm(`Исключить «${s.full_name}» из клуба?`) && setPro(s, null)}
                            className={`${btn} text-red-300 hover:bg-red-500/10`}
                          >
                            Исключить
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!!busy}
                          onClick={() => setPro(s, addMonths(new Date(), PRO_FREE_MONTHS))}
                          className={`${btn} bg-gradient-to-r from-amber-300 to-amber-400 text-zinc-950 font-bold`}
                        >
                          <Icon name="crown" className="az-ii" /> Пригласить в PRO (год бесплатно)
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Закрытые проекты */}
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 md:p-7 space-y-4">
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400">Закрытые проекты</h2>
          <p className="text-xs text-zinc-500">
            Чтобы создать закрытый проект, запустите тендер на странице{' '}
            <Link href="/tenders" className="text-amber-300 hover:underline">Тендеры</Link> и поставьте галочку «Закрытый проект». Здесь можно
            закрыть или открыть уже созданный тендер.
          </p>
          {tenders.length === 0 ? (
            <p className="text-sm text-zinc-500">Открытых тендеров нет.</p>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {tenders.map((t) => (
                <div key={t.id} className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <Link href={`/tenders/${t.id}`} className="text-sm text-zinc-200 hover:text-amber-200">
                    {t.pro_only && <span className="mr-2 text-amber-300"><Icon name="lock" className="az-ii" /></span>}
                    {t.category} · {formatEventDate(t.event_date)} · {t.location} · {formatEuro(t.budget)}
                  </Link>
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() =>
                      run(
                        `tender-${t.id}`,
                        () => db.rpc('admin_set_tender_pro_only', { p_tender_id: t.id, p_pro_only: !t.pro_only }),
                        t.pro_only ? 'Тендер открыт для всех' : 'Тендер стал закрытым проектом для PRO'
                      )
                    }
                    className={`${btn} ${t.pro_only ? 'bg-amber-500 text-zinc-950 font-bold' : 'bg-zinc-800 hover:bg-zinc-700'}`}
                  >
                    {t.pro_only ? 'Только PRO ✓' : 'Сделать только для PRO'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

function Center({ text }: { text: string }) {
  return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">{text}</div>
}
