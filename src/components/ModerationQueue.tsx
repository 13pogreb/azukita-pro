'use client'

import { toast } from '@/components/ui/Toaster'
import { PROFILE_PUBLIC_COLUMNS } from '@/lib/profileColumns'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useCallback, useEffect, useState } from 'react'
import { findContactFlags, MODERATION_FIELD_LABELS } from '@/lib/moderation'
import Icon from '@/components/ui/Icon'

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

interface QueueProfile {
  id: string
  email: string | null
  full_name: string | null
  category: string | null
  price: string | null
  description: string | null
  bio: string | null
  avatar_url: string | null
  phone: string | null
  location: string | null
  portfolio_images: string[] | null
  gallery: string[] | null
  moderation_status: string
  created_at: string | null
  [key: string]: Json | undefined
}

interface QueueService {
  id: string
  specialist_id: string
  title: string
  category: string | null
  city: string | null
  price_label: string | null
  description: string | null
}

const TEXT_FIELDS = ['full_name', 'category', 'price', 'location', 'phone', 'description', 'bio']
const IMAGE_FIELDS = ['avatar_url', 'portfolio_images', 'gallery']

function asImages(value: Json | undefined): string[] {
  if (!value) return []
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string')
  return []
}

function asText(value: Json | undefined): string {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : JSON.stringify(value)
}

function Flags({ flags }: { flags: string[] }) {
  if (flags.length === 0) {
    return <span className="text-[10px] uppercase tracking-widest text-emerald-400/80">Контактов в тексте не найдено</span>
  }
  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      <span className="text-[10px] uppercase tracking-widest text-red-400">⚠ Похоже на контакты:</span>
      {flags.map((f) => (
        <span key={f} className="text-[10px] px-2 py-0.5 rounded border bg-red-500/10 text-red-300 border-red-500/30">{f}</span>
      ))}
    </div>
  )
}

function Thumbs({ urls }: { urls: string[] }) {
  if (urls.length === 0) return <span className="text-xs text-zinc-600">нет</span>
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((u) => (
        <a key={u} href={u} target="_blank" rel="noreferrer">
          <img src={u} alt="" className="w-16 h-16 rounded-lg object-cover border border-zinc-700" />
        </a>
      ))}
    </div>
  )
}

export default function ModerationQueue({
  onProfileModerated,
}: {
  onProfileModerated?: (id: string, status: string) => void
}) {
  // Один клиент на всё время жизни компонента (иначе очередь перезагружалась бы бесконечно)
  const [supabase] = useState(() =>
    createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
  )
  const [loading, setLoading] = useState(true)
  const [newProfiles, setNewProfiles] = useState<QueueProfile[]>([])
  // Специалисты, которые зарегистрировались, но ещё не сохранили анкету (статус draft)
  const [drafts, setDrafts] = useState<QueueProfile[]>([])
  const [changed, setChanged] = useState<{ profile: QueueProfile; changes: Record<string, Json> }[]>([])
  const [services, setServices] = useState<(QueueService & { owner: string })[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [pendingRes, changesRes, servicesRes, draftsRes] = await Promise.all([
      supabase.from('profiles').select(PROFILE_PUBLIC_COLUMNS).eq('role', 'specialist').eq('moderation_status', 'pending').order('created_at'),
      supabase.from('profile_pending_changes').select('profile_id, changes, updated_at').order('updated_at'),
      supabase.from('services').select('*').eq('moderation_status', 'pending').order('created_at'),
      supabase.from('profiles').select(PROFILE_PUBLIC_COLUMNS).eq('role', 'specialist').eq('moderation_status', 'draft').order('created_at', { ascending: false }),
    ])

    if (pendingRes.error || changesRes.error || servicesRes.error) {
      setError('Не удалось загрузить очередь модерации. Возможно, ещё не выполнен SQL-скрипт profile-moderation.sql.')
      setLoading(false)
      return
    }

    const changeRows = (changesRes.data || []) as { profile_id: string; changes: Record<string, Json> }[]
    const serviceRows = (servicesRes.data || []) as QueueService[]
    const ids = Array.from(new Set([...changeRows.map((c) => c.profile_id), ...serviceRows.map((s) => s.specialist_id)]))
    const owners: Record<string, QueueProfile> = {}
    if (ids.length > 0) {
      const { data } = await supabase.from('profiles').select(PROFILE_PUBLIC_COLUMNS).in('id', ids)
      ;((data || []) as unknown as QueueProfile[]).forEach((p) => (owners[p.id] = p))
    }

    // Телефон и e-mail закрыты в базе, администратор получает их отдельной функцией
    const pendingProfiles = (pendingRes.data || []) as unknown as QueueProfile[]
    const draftProfiles = (draftsRes.data || []) as unknown as QueueProfile[]
    const contactIds = Array.from(
      new Set([...pendingProfiles.map((p) => p.id), ...draftProfiles.map((p) => p.id), ...Object.keys(owners)])
    )
    if (contactIds.length > 0) {
      const { data: contacts } = await supabase.rpc('admin_profile_contacts', { p_ids: contactIds })
      const byId: Record<string, { email: string | null; phone: string | null }> = {}
      ;((contacts || []) as { id: string; email: string | null; phone: string | null }[]).forEach(
        (c) => (byId[c.id] = c)
      )
      for (const p of [...pendingProfiles, ...draftProfiles, ...Object.values(owners)]) {
        if (byId[p.id]) {
          p.email = byId[p.id].email
          p.phone = byId[p.id].phone
        }
      }
    }

    setError('')
    setNewProfiles(pendingProfiles)
    setDrafts(draftProfiles)
    setChanged(
      changeRows
        .filter((c) => owners[c.profile_id])
        .map((c) => ({ profile: owners[c.profile_id], changes: c.changes || {} }))
    )
    setServices(serviceRows.map((s) => ({ ...s, owner: owners[s.specialist_id]?.full_name || owners[s.specialist_id]?.email || 'Специалист' })))
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    const start = async () => {
      await load()
    }
    start()
  }, [load])

  const moderateProfile = async (id: string, approve: boolean, hadChanges: boolean) => {
    let note: string | null = null
    if (!approve) {
      note = window.prompt('Причина отказа (её увидит специалист в кабинете):', 'Уберите из анкеты контакты: ссылки, ники, телефоны')
      if (note === null) return
    }
    setBusyId(id)
    const { error: rpcError } = await supabase.rpc('admin_moderate_profile', { p_id: id, p_approve: approve, p_note: note })
    setBusyId(null)
    if (rpcError) {
      toast('Ошибка: ' + rpcError.message, true)
      return
    }
    onProfileModerated?.(id, approve || hadChanges ? 'approved' : 'rejected')
    await load()
  }

  const moderateService = async (id: string, approve: boolean) => {
    let note: string | null = null
    if (!approve) {
      note = window.prompt('Причина отказа (её увидит специалист в кабинете):', 'Уберите из описания контакты')
      if (note === null) return
    }
    setBusyId(id)
    const { error: rpcError } = await supabase.rpc('admin_moderate_service', { p_id: id, p_approve: approve, p_note: note })
    setBusyId(null)
    if (rpcError) {
      toast('Ошибка: ' + rpcError.message, true)
      return
    }
    await load()
  }

  const total = newProfiles.length + changed.length + services.length

  const buttons = (onApprove: () => void, onReject: () => void, id: string) => (
    <div className="flex gap-2 shrink-0">
      <button
        type="button"
        disabled={busyId === id}
        onClick={onApprove}
        className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-xl transition disabled:opacity-50"
      >
        <Icon name="check" className="az-ii" /> Одобрить
      </button>
      <button
        type="button"
        disabled={busyId === id}
        onClick={onReject}
        className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs uppercase tracking-wider rounded-xl transition disabled:opacity-50"
      >
        <Icon name="x" className="az-ii" /> Отклонить
      </button>
    </div>
  )

  return (
    <section className="bg-zinc-900/60 border border-amber-500/30 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-zinc-800 pb-4 gap-4">
        <div>
          <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Модерация анкет</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Новые анкеты и изменения не видны на сайте, пока вы их не одобрите. Красным подсвечено то, что похоже на контакты в обход сайта.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className={`text-xs px-3 py-1 rounded-full border ${total > 0 ? 'bg-red-500/10 text-red-300 border-red-500/30' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>
            {total > 0 ? `Ждут проверки: ${total}` : 'Очередь пуста'}
          </span>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              load()
            }}
            className="py-2 text-xs text-zinc-400 hover:text-zinc-200 underline">
            Обновить
          </button>
        </div>
      </div>

      {error && <div className="text-sm text-red-400">{error}</div>}
      {loading && <div className="text-xs text-zinc-500 uppercase tracking-widest">Загрузка…</div>}

      {!loading && !error && total === 0 && (
        <div className="text-center py-6 text-zinc-500 text-xs uppercase tracking-widest">Новых анкет и изменений нет</div>
      )}

      {/* Зарегистрировались как специалисты, но анкету ещё не сохранили */}
      {!loading && !error && drafts.length > 0 && (
        <div className="border border-zinc-800 rounded-2xl p-5 space-y-3 bg-zinc-950/40">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-zinc-400">
              Зарегистрировались, но ещё не заполнили анкету: {drafts.length}
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              Проверять пока нечего. Анкета появится здесь сама, когда специалист заполнит её в кабинете и нажмёт «Сохранить».
            </p>
          </div>
          <ul className="space-y-1.5">
            {drafts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="text-amber-100">{p.full_name || 'Без имени'}</span>
                <span className="text-xs text-zinc-500">{p.email || 'e-mail не найден'}</span>
                {p.created_at && (
                  <span className="text-xs text-zinc-600">
                    с {new Date(p.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Новые анкеты */}
      {newProfiles.map((p) => {
        const flags = findContactFlags(...TEXT_FIELDS.map((f) => asText(p[f])))
        return (
          <div key={p.id} className="border border-zinc-800 rounded-2xl p-5 space-y-4 bg-zinc-950/40">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
              <div className="flex items-center gap-3">
                {p.avatar_url ? (
                  <img src={p.avatar_url} alt="" className="w-14 h-14 rounded-full object-cover border border-zinc-700" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-zinc-800 border border-zinc-700" />
                )}
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-sky-400">Новая анкета</div>
                  <div className="font-medium text-amber-100">{p.full_name || 'Без имени'}</div>
                  <div className="text-xs text-zinc-500">{p.email}</div>
                </div>
              </div>
              {buttons(() => moderateProfile(p.id, true, false), () => moderateProfile(p.id, false, false), p.id)}
            </div>
            <Flags flags={flags} />
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {TEXT_FIELDS.filter((f) => f !== 'full_name' && asText(p[f])).map((f) => (
                <div key={f} className={f === 'description' || f === 'bio' ? 'md:col-span-2' : ''}>
                  <dt className="text-[10px] uppercase tracking-widest text-zinc-500">{MODERATION_FIELD_LABELS[f]}</dt>
                  <dd className="text-zinc-200 whitespace-pre-wrap break-words">{asText(p[f])}</dd>
                </div>
              ))}
            </dl>
            {asImages(p.portfolio_images as Json).length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-widest text-zinc-500">Портфолио</div>
                <Thumbs urls={asImages(p.portfolio_images as Json)} />
              </div>
            )}
          </div>
        )
      })}

      {/* Изменения уже одобренных анкет */}
      {changed.map(({ profile: p, changes }) => {
        const keys = Object.keys(changes).filter((k) => MODERATION_FIELD_LABELS[k])
        const flags = findContactFlags(...keys.filter((k) => TEXT_FIELDS.includes(k)).map((k) => asText(changes[k])))
        return (
          <div key={p.id} className="border border-zinc-800 rounded-2xl p-5 space-y-4 bg-zinc-950/40">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
              <div className="flex items-center gap-3">
                {p.avatar_url ? (
                  <img src={p.avatar_url} alt="" className="w-14 h-14 rounded-full object-cover border border-zinc-700" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-zinc-800 border border-zinc-700" />
                )}
                <div>
                  <div className="text-[10px] uppercase tracking-widest text-amber-400">Изменения в анкете (на сайте пока старая версия)</div>
                  <div className="font-medium text-amber-100">{p.full_name || 'Без имени'}</div>
                  <div className="text-xs text-zinc-500">{p.email}</div>
                </div>
              </div>
              {buttons(() => moderateProfile(p.id, true, true), () => moderateProfile(p.id, false, true), p.id)}
            </div>
            <Flags flags={flags} />
            <div className="space-y-3">
              {keys.map((k) => (
                <div key={k} className="grid grid-cols-1 md:grid-cols-[140px_1fr_1fr] gap-2 text-sm border-t border-zinc-800/60 pt-3">
                  <div className="text-[10px] uppercase tracking-widest text-zinc-500">{MODERATION_FIELD_LABELS[k]}</div>
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-zinc-600 mb-1">Было</div>
                    {IMAGE_FIELDS.includes(k) ? (
                      <Thumbs urls={asImages(p[k] as Json)} />
                    ) : (
                      <div className="text-zinc-500 whitespace-pre-wrap break-words">{asText(p[k]) || '—'}</div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-emerald-500 mb-1">Стало</div>
                    {IMAGE_FIELDS.includes(k) ? (
                      <Thumbs urls={asImages(changes[k])} />
                    ) : (
                      <div className="text-zinc-100 whitespace-pre-wrap break-words">{asText(changes[k]) || '—'}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}

      {/* Новые пакеты услуг */}
      {services.map((s) => {
        const flags = findContactFlags(s.title, s.description, s.price_label, s.city)
        return (
          <div key={s.id} className="border border-zinc-800 rounded-2xl p-5 space-y-3 bg-zinc-950/40">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
              <div>
                <div className="text-[10px] uppercase tracking-widest text-violet-400">Новый пакет услуг · {s.owner}</div>
                <div className="font-medium text-amber-100">{s.title}</div>
                <div className="text-xs text-zinc-500">
                  {s.price_label || 'По запросу'}
                  {s.city ? ` · ${s.city}` : ''}
                </div>
              </div>
              {buttons(() => moderateService(s.id, true), () => moderateService(s.id, false), s.id)}
            </div>
            <Flags flags={flags} />
            {s.description && <p className="text-sm text-zinc-300 whitespace-pre-wrap break-words">{s.description}</p>}
          </div>
        )
      })}
    </section>
  )
}
