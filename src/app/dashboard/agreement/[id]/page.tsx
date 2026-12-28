'use client'

// Соглашение по заявке: специалист отправляет (и подписывает), клиент читает и подписывает.
// После подписи обеих сторон соглашение можно распечатать или сохранить в PDF. SQL: supabase/agreements.sql
import Link from 'next/link'
import { Suspense, use, useEffect, useState } from 'react'
import { Card, ClubPage, Loading, useRequireUser } from '@/components/club/ui'
import { getSupabase } from '@/lib/useCurrentUser'
import {
  DEFAULT_AGREEMENT,
  buildAgreementBody,
  formatDateTime,
  type AgreementRow,
  type AgreementTemplate,
} from '@/lib/agreements'
import Icon from '@/components/ui/Icon'

type Req = {
  id: string
  specialist_id: string
  client_id: string | null
  client_name: string | null
  event_date: string | null
  city: string | null
  offered_price: string | null
  budget: string | null
  deal_amount: number | null
  status: string
}

type State = {
  req: Req
  agreement: AgreementRow | null
  template: AgreementTemplate | null
  specialistName: string
}

// Сообщение в чат заявки: вторая сторона увидит его и получит уведомление в Telegram
async function postToChat(req: Req, senderId: string, body: string) {
  const receiverId = senderId === req.specialist_id ? req.client_id : req.specialist_id
  if (!receiverId) return
  const { data: saved } = await getSupabase()
    .from('messages')
    .insert([{ request_id: req.id, sender_id: senderId, receiver_id: receiverId, body }])
    .select('id')
    .single()
  if (saved?.id) {
    fetch('/api/telegram/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: saved.id }),
      keepalive: true,
    }).catch(() => {})
  }
}

function AgreementContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { loading, user } = useRequireUser()
  const [state, setState] = useState<State | null>(null)
  const [problem, setProblem] = useState('')
  const [draft, setDraft] = useState('')
  const [signName, setSignName] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = async (uid: string) => {
    const supabase = getSupabase()
    const { data: req } = await supabase
      .from('requests')
      .select('id, specialist_id, client_id, client_name, event_date, city, offered_price, budget, deal_amount, status')
      .eq('id', id)
      .maybeSingle()
    if (!req) {
      setProblem('Заявка не найдена.')
      return
    }
    const r = req as Req
    const [agrRes, tplRes, nameRes] = await Promise.all([
      supabase.from('request_agreements').select('*').eq('request_id', id).maybeSingle(),
      uid === r.specialist_id
        ? supabase.from('agreement_templates').select('specialist_id, enabled, body').eq('specialist_id', uid).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase.from('profiles').select('full_name').eq('id', r.specialist_id).maybeSingle(),
    ])
    if (agrRes.error) {
      setProblem('Соглашения пока не подключены. Администратору нужно запустить supabase/agreements.sql.')
      return
    }
    const agreement = (agrRes.data as AgreementRow | null) || null
    const template = (tplRes.data as AgreementTemplate | null) || null
    const specialistName = (nameRes.data as { full_name: string | null } | null)?.full_name || ''
    setState({ req: r, agreement, template, specialistName })
    setDraft(
      agreement?.body ||
        buildAgreementBody(template?.body?.trim() ? template.body : DEFAULT_AGREEMENT, r, specialistName)
    )
    if (uid === r.client_id) setSignName(r.client_name || '')
  }

  useEffect(() => {
    if (user) void Promise.resolve().then(() => load(user.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, id])

  if (loading || !user) return <Loading />
  if (problem)
    return (
      <ClubPage title="📝 Соглашение" subtitle="Заявка">
        <Card>
          <p className="text-sm text-zinc-300">{problem}</p>
        </Card>
      </ClubPage>
    )
  if (!state) return <Loading />

  const { req, agreement, specialistName } = state
  const isSpec = user.id === req.specialist_id
  const isClient = user.id === req.client_id
  const signed = Boolean(agreement?.client_signed_at)
  const closed = req.status === 'cancelled' || req.status === 'rejected'

  const send = async () => {
    setBusy(true)
    setError('')
    const { error: e } = await getSupabase().rpc('send_agreement', { p_request: req.id, p_body: draft })
    if (e) {
      setBusy(false)
      setError(e.message.includes('ALREADY_SIGNED') ? 'Клиент уже подписал соглашение.' : 'Не получилось отправить.')
      return
    }
    await postToChat(
      req,
      user.id,
      `📝 Отправил вам соглашение по заявке. Прочитайте и подпишите: ${window.location.origin}/dashboard/agreement/${req.id}`
    )
    await load(user.id)
    setBusy(false)
  }

  const sign = async () => {
    setBusy(true)
    setError('')
    const { error: e } = await getSupabase().rpc('sign_agreement', { p_request: req.id, p_name: signName })
    if (e) {
      setBusy(false)
      setError('Не получилось подписать. Обновите страницу и попробуйте ещё раз.')
      return
    }
    await postToChat(req, user.id, `📝 Я подписал(а) соглашение: ${window.location.origin}/dashboard/agreement/${req.id}`)
    await load(user.id)
    setBusy(false)
  }

  return (
    <ClubPage title="📝 Соглашение" subtitle={`Заявка · ${specialistName || 'специалист'}`}>
      {/* Специалист: составить и отправить */}
      {isSpec && !signed && (
        <Card>
          {closed ? (
            <p className="text-sm text-zinc-300">Заявка закрыта, соглашение отправить нельзя.</p>
          ) : !req.client_id ? (
            <p className="text-sm text-zinc-300">У клиента нет аккаунта на сайте, подписать он не сможет.</p>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-zinc-300">
                {agreement
                  ? `Отправлено ${formatDateTime(agreement.specialist_signed_at)}, ждём подписи клиента. Пока клиент не подписал, текст можно поправить и отправить заново.`
                  : 'Проверьте текст. Дата, город и цена взяты из заявки. Нажимая «Подписать и отправить», вы подписываете соглашение.'}
              </p>
              <textarea
                rows={18}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 leading-relaxed focus:border-amber-500 outline-none"
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy || !draft.trim()}
                  onClick={send}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-amber-400 transition disabled:opacity-50"
                >
                  {busy ? 'Отправка...' : agreement ? 'Отправить заново' : 'Подписать и отправить клиенту'}
                </button>
                {!state.template?.enabled && (
                  <Link href="/dashboard" className="text-xs text-zinc-500 hover:text-amber-300">
                    Свой текст по умолчанию задаётся в профиле → «Соглашение с клиентом»
                  </Link>
                )}
              </div>
            </div>
          )}
          {error && <p className="text-xs text-red-400">{error}</p>}
        </Card>
      )}

      {/* Клиент: соглашения ещё нет */}
      {isClient && !agreement && (
        <Card>
          <p className="text-sm text-zinc-300">Специалист ещё не отправил соглашение по этой заявке.</p>
        </Card>
      )}

      {/* Текст соглашения (клиенту, после подписи — всем) */}
      {agreement && (isClient || signed || !isSpec) && (
        <section
          data-print
          className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-5 md:p-8 space-y-6 print:border-0 print:bg-white print:text-black"
        >
          <div className="space-y-1">
            <h2 className="text-xl font-light text-amber-100 print:text-black">Соглашение об оказании услуг</h2>
            <p className="text-xs text-zinc-500">
              AZUKITA PRO · заявка №{req.id.slice(0, 8)} · отправлено {formatDateTime(agreement.created_at)}
            </p>
          </div>
          <div className="whitespace-pre-wrap text-sm text-zinc-200 leading-relaxed print:text-black">{agreement.body}</div>

          <div className="grid sm:grid-cols-2 gap-4 border-t border-zinc-800 pt-5 text-sm">
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-widest text-zinc-500">Специалист</div>
              <div className="text-zinc-100 print:text-black">{specialistName || '—'}</div>
              <div className="text-xs text-emerald-400"><Icon name="check" className="az-ii" /> Подписано {formatDateTime(agreement.specialist_signed_at)}</div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-widest text-zinc-500">Клиент</div>
              {signed ? (
                <>
                  <div className="text-zinc-100 print:text-black">{agreement.client_sign_name}</div>
                  <div className="text-xs text-emerald-400"><Icon name="check" className="az-ii" /> Подписано {formatDateTime(agreement.client_signed_at)}</div>
                </>
              ) : (
                <div className="text-xs text-amber-300">Ждёт подписи</div>
              )}
            </div>
          </div>
          <p className="text-[11px] text-zinc-500">
            Подписано на сайте AZUKITA PRO простой электронной подписью: сайт хранит, кто и когда подписал.
          </p>
        </section>
      )}

      {/* Клиент подписывает */}
      {isClient && agreement && !signed && (
        <Card gold>
          <div className="space-y-3">
            <label className="block text-xs text-zinc-400 space-y-1">
              <span>Ваше имя и фамилия</span>
              <input
                value={signName}
                onChange={(e) => setSignName(e.target.value)}
                className="w-full sm:w-80 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-zinc-200 focus:border-amber-500 outline-none"
              />
            </label>
            <label className="flex items-start gap-2 text-sm text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
                className="accent-amber-500 w-4 h-4 mt-0.5"
              />
              Я прочитал(а) соглашение и согласен(на) с условиями
            </label>
            <button
              type="button"
              disabled={busy || !agree || !signName.trim()}
              onClick={sign}
              className="px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-amber-400 transition disabled:opacity-50"
            >
              {busy ? 'Подписываем...' : 'Подписываю'}
            </button>
            {error && <p className="text-xs text-red-400">{error}</p>}
          </div>
        </Card>
      )}

      {signed && (
        <button
          type="button"
          onClick={() => window.print()}
          className="print:hidden px-5 py-2.5 rounded-xl border border-amber-500/40 text-amber-300 text-xs uppercase tracking-wider hover:bg-amber-500/10 transition"
        >
          🖨 Распечатать или сохранить в PDF
        </button>
      )}
    </ClubPage>
  )
}

export default function AgreementPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <AgreementContent params={params} />
    </Suspense>
  )
}
