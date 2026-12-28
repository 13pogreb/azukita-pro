'use client'

// Админка: проверка анкет раздела «Продвижение» (блогеры, таргетологи, SMM, агентства).
import { toast } from '@/components/ui/Toaster'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { getSupabase } from '@/lib/useCurrentUser'
import {
  MARKETER_STATUS_LABEL,
  formatEuro,
  formatFollowers,
  isBloggerKind,
  kindInfo,
  socialHref,
  socialNick,
  type MarketerPackage,
  type MarketerProfile,
} from '@/lib/marketers'
import Icon from '@/components/ui/Icon'

const ADMIN_EMAIL = '13.pogrebnyak@gmail.com'

type Tab = 'pending' | 'approved' | 'rejected' | 'draft'

const TABS: { id: Tab; label: string }[] = [
  { id: 'pending', label: 'На проверке' },
  { id: 'approved', label: 'Одобрены' },
  { id: 'rejected', label: 'Отклонены' },
  { id: 'draft', label: 'Не заполнили анкету' },
]

export default function AdminPromotionPage() {
  const supabase = getSupabase()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('pending')
  const [items, setItems] = useState<MarketerProfile[]>([])
  const [drafts, setDrafts] = useState<{ id: string; created_at: string | null }[]>([])
  const [packages, setPackages] = useState<MarketerPackage[]>([])
  const [emails, setEmails] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    const [mRes, pRes, rolesRes] = await Promise.all([
      supabase.from('marketer_profiles').select('*').order('updated_at', { ascending: true }),
      supabase.from('marketer_packages').select('*').order('price'),
      supabase.from('profiles').select('id, created_at').eq('role', 'marketer'),
    ])
    if (mRes.error) {
      setError('Не удалось загрузить анкеты. Скорее всего, ещё не выполнен SQL-скрипт supabase/marketers.sql.')
      setLoading(false)
      return
    }
    const list = (mRes.data || []) as MarketerProfile[]
    const filled = new Set(list.map((m) => m.id))
    const noForm = ((rolesRes.data || []) as { id: string; created_at: string | null }[]).filter((p) => !filled.has(p.id))
    setItems(list)
    setDrafts(noForm)
    setPackages((pRes.data || []) as MarketerPackage[])
    const ids = [...list.map((m) => m.id), ...noForm.map((d) => d.id)]
    if (ids.length > 0) {
      const { data } = await supabase.rpc('admin_profile_contacts', { p_ids: ids })
      const map: Record<string, string> = {}
      ;((data || []) as { id: string; email: string | null }[]).forEach((c) => {
        if (c.email) map[c.id] = c.email
      })
      setEmails(map)
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    const check = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user || user.email !== ADMIN_EMAIL) {
        toast('Доступ запрещен. Только для администратора!', true)
        window.location.href = '/'
        return
      }
      load()
    }
    check()
  }, [supabase, load])

  const moderate = async (m: MarketerProfile, approve: boolean) => {
    const note = (notes[m.id] || '').trim()
    if (!approve && !note && !window.confirm('Отклонить без причины? Человек не поймёт, что исправить.')) return
    setBusyId(m.id)
    const { error: rpcError } = await supabase.rpc('admin_moderate_marketer', { p_id: m.id, p_approve: approve, p_note: note || null })
    setBusyId(null)
    if (rpcError) return toast('Ошибка: ' + rpcError.message, true)
    setItems((prev) =>
      prev.map((x) =>
        x.id === m.id ? { ...x, moderation_status: approve ? 'approved' : 'rejected', moderation_note: approve ? null : note || null } : x
      )
    )
  }

  const counts: Record<Tab, number> = {
    pending: items.filter((m) => m.moderation_status === 'pending').length,
    approved: items.filter((m) => m.moderation_status === 'approved').length,
    rejected: items.filter((m) => m.moderation_status === 'rejected').length,
    draft: drafts.length,
  }
  const shown = items.filter((m) => m.moderation_status === tab)

  if (loading) {
    return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">Загрузка…</div>
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 px-4 py-6 md:p-12">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-800 pb-6">
          <div>
            <h1 className="text-2xl font-light tracking-wide text-amber-100">Продвижение: проверка анкет</h1>
            <p className="text-sm text-zinc-400 mt-2 max-w-2xl">
              Блогеры, таргетологи, SMM и агентства. Одобренных видят только специалисты в разделе «Продвижение». У блогеров
              сверяйте число подписчиков со скриншотом статистики.
            </p>
          </div>
          <Link href="/admin" className="text-xs text-amber-300 hover:text-amber-200 underline underline-offset-4">
            ← Админка
          </Link>
        </div>

        {error && <div className="border border-amber-500/30 bg-amber-500/10 text-amber-200 rounded-2xl p-4 text-sm">{error}</div>}

        <div className="flex gap-2 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 px-4 py-2 rounded-full text-sm border transition ${
                tab === t.id ? 'bg-amber-500 text-zinc-950 border-amber-500 font-medium' : 'bg-zinc-900 text-zinc-300 border-zinc-800'
              }`}
            >
              {t.label} · {counts[t.id]}
            </button>
          ))}
        </div>

        {tab === 'draft' ? (
          drafts.length === 0 ? (
            <Empty />
          ) : (
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-3xl divide-y divide-zinc-800">
              {drafts.map((d) => (
                <div key={d.id} className="px-5 py-3 flex justify-between gap-3 text-sm">
                  <span className="text-zinc-300 break-all">{emails[d.id] || d.id}</span>
                  <span className="text-zinc-500 text-xs shrink-0">{d.created_at ? new Date(d.created_at).toLocaleDateString('ru-RU') : ''}</span>
                </div>
              ))}
            </div>
          )
        ) : shown.length === 0 ? (
          <Empty />
        ) : (
          <div className="space-y-5">
            {shown.map((m) => {
              const info = kindInfo(m.kind)
              const ig = socialHref(m.instagram_url, 'instagram')
              const tt = socialHref(m.tiktok_url, 'tiktok')
              const web = socialHref(m.website_url, 'web')
              const pk = packages.filter((p) => p.marketer_id === m.id)
              return (
                <article key={m.id} className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-6 space-y-4">
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-full overflow-hidden bg-zinc-800 border border-zinc-700 shrink-0 flex items-center justify-center text-xl">
                      {m.avatar_url ? <img src={m.avatar_url} alt="" className="w-full h-full object-cover" /> : info.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg text-amber-100">{m.display_name || 'Без имени'}</div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400 mt-1">
                        <span className="text-fuchsia-300">
                          {info.icon} {info.label}
                        </span>
                        {m.city && <span><Icon name="pin" className="az-ii" /> {m.city}</span>}
                        {isBloggerKind(m.kind) && <span><Icon name="friends" className="az-ii" /> {formatFollowers(m.followers)} подписчиков</span>}
                        {emails[m.id] && <span className="break-all">✉ {emails[m.id]}</span>}
                        <span>{MARKETER_STATUS_LABEL[m.moderation_status]}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs">
                    {ig && <a href={ig} target="_blank" rel="noopener noreferrer" className="text-amber-300 underline">Instagram {socialNick(m.instagram_url)}</a>}
                    {tt && <a href={tt} target="_blank" rel="noopener noreferrer" className="text-amber-300 underline">TikTok {socialNick(m.tiktok_url)}</a>}
                    {web && <a href={web} target="_blank" rel="noopener noreferrer" className="text-amber-300 underline">{m.website_url}</a>}
                    {!ig && !tt && !web && <span className="text-zinc-500">Ссылок нет</span>}
                  </div>

                  {(m.topics || []).length > 0 && <div className="text-xs text-zinc-400">Тематика: {(m.topics || []).join(', ')}</div>}
                  {m.bio && <p className="text-sm text-zinc-300 whitespace-pre-line">{m.bio}</p>}

                  <div className="flex flex-wrap gap-6">
                    {isBloggerKind(m.kind) && (
                      <div>
                        <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-2">Скриншот статистики</div>
                        {m.stats_image_url ? (
                          <a href={m.stats_image_url} target="_blank" rel="noreferrer">
                            <img src={m.stats_image_url} alt="" className="h-32 rounded-xl border border-zinc-700" />
                          </a>
                        ) : (
                          <span className="text-xs text-red-400">не загружен</span>
                        )}
                      </div>
                    )}
                    {(m.portfolio_images || []).length > 0 && (
                      <div>
                        <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-2">Кейсы</div>
                        <div className="flex flex-wrap gap-2">
                          {(m.portfolio_images || []).map((u) => (
                            <a key={u} href={u} target="_blank" rel="noreferrer">
                              <img src={u} alt="" className="w-16 h-16 rounded-lg object-cover border border-zinc-700" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-2">Пакеты</div>
                    {pk.length === 0 ? (
                      <span className="text-xs text-zinc-500">нет</span>
                    ) : (
                      <ul className="text-sm text-zinc-300 space-y-1">
                        {pk.map((p) => (
                          <li key={p.id}>
                            {p.title} — <span className="font-mono text-emerald-400">{formatEuro(p.price)}</span>
                            {!p.is_active && <span className="text-zinc-500"> (скрыт)</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {m.moderation_status === 'rejected' && m.moderation_note && (
                    <div className="text-xs text-red-300">Причина отказа: {m.moderation_note}</div>
                  )}

                  <div className="border-t border-zinc-800 pt-4 flex flex-col md:flex-row gap-2">
                    <input
                      value={notes[m.id] || ''}
                      onChange={(e) => setNotes({ ...notes, [m.id]: e.target.value })}
                      placeholder="Причина отказа (увидит человек)"
                      className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-zinc-200 focus:border-amber-500 outline-none"
                    />
                    {m.moderation_status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => moderate(m, true)}
                        className="px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider border bg-emerald-500/15 text-emerald-300 border-emerald-500/30 disabled:opacity-50"
                      >
                        Одобрить
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => moderate(m, false)}
                      className="px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider border bg-red-500/10 text-red-400 border-red-500/20 disabled:opacity-50"
                    >
                      {m.moderation_status === 'approved' ? 'Снять с показа' : 'Отклонить'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}

function Empty() {
  return <div className="text-center py-14 text-zinc-500 text-sm border border-dashed border-zinc-800 rounded-3xl">Пусто</div>
}
