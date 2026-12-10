'use client'

// Комната праздника → «Документы»: согласованная цена и соглашение из заявки, смета с галочками,
// ссылки (договор, референсы), до 6 сжатых картинок-референсов. SQL: supabase/event-rooms-docs.sql
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { btnAmber, btnGhost, btnPrimary, cardCls, inputCls, labelCls, sectionTitle } from '@/components/planner/ui'
import { getSupabase } from '@/lib/useCurrentUser'
import { toJpeg } from '@/lib/uploadImage'
import {
  ROOM_BUCKET,
  ROOM_DOCS_SQL_HINT,
  ROOM_MAX_IMAGES,
  euro,
  roomError,
  type EventRoom,
  type RoomDoc,
} from '@/lib/eventRooms'

type Deal = {
  price: number | null
  priceLabel: string | null
  deposit: string | null
  cancellation: string | null
  agreement: 'none' | 'sent' | 'signed'
}

type Props = {
  room: EventRoom
  role: string | null
  userId: string
  onChanged: () => void
}

const CATEGORY_LABEL: Record<string, string> = {
  contract: 'Договор',
  reference: 'Референс',
  other: 'Ссылка',
}

export default function RoomDocs({ room, role, userId, onChanged }: Props) {
  const [docs, setDocs] = useState<RoomDoc[] | null>(null)
  const [missing, setMissing] = useState(false)
  const [deal, setDeal] = useState<Deal | null>(null)
  const [images, setImages] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<'' | 'estimate' | 'link'>('')
  const [editing, setEditing] = useState<RoomDoc | null>(null)

  const isClient = role === 'client'
  const isSpec = role === 'owner' || role === 'specialist'

  const load = useCallback(async () => {
    const supabase = getSupabase()
    const { data, error: e } = await supabase.from('event_room_docs').select('*').eq('room_id', room.id).order('created_at')
    if (e) {
      setMissing(true)
      setDocs([])
      return
    }
    const list = (data || []) as RoomDoc[]
    setDocs(list)
    // Картинки в закрытом бакете: временные ссылки на час
    const paths = list.filter((d) => d.kind === 'image' && d.file_path).map((d) => d.file_path as string)
    if (paths.length) {
      const { data: signed } = await supabase.storage.from(ROOM_BUCKET).createSignedUrls(paths, 3600)
      const map: Record<string, string> = {}
      for (const s of signed || []) if (s.path && s.signedUrl) map[s.path] = s.signedUrl
      setImages(map)
    } else setImages({})
  }, [room.id])

  // Цена и соглашение из заявки, по которой открыта комната
  useEffect(() => {
    if (!room.request_id) return
    const loadDeal = async () => {
      const supabase = getSupabase()
      const [reqRes, offerRes, agrRes] = await Promise.all([
        supabase.from('requests').select('deal_amount, offered_price, budget').eq('id', room.request_id).maybeSingle(),
        supabase
          .from('offers')
          .select('price, deposit_note, cancellation_terms, status, created_at')
          .eq('request_id', room.request_id)
          .in('status', ['accepted', 'paid', 'sent'])
          .order('created_at', { ascending: false })
          .limit(1),
        supabase.from('request_agreements').select('client_signed_at').eq('request_id', room.request_id).maybeSingle(),
      ])
      const req = reqRes.data as { deal_amount: number | null; offered_price: string | null; budget: string | null } | null
      const offer = ((offerRes.data || []) as { price: number; deposit_note: string; cancellation_terms: string }[])[0]
      const agr = agrRes.data as { client_signed_at: string | null } | null
      setDeal({
        price: offer?.price ?? req?.deal_amount ?? null,
        priceLabel: offer || req?.deal_amount ? null : req?.offered_price || null,
        deposit: offer?.deposit_note || null,
        cancellation: offer?.cancellation_terms || null,
        agreement: agr ? (agr.client_signed_at ? 'signed' : 'sent') : 'none',
      })
    }
    void loadDeal()
  }, [room.request_id])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const run = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    const { data, error: e } = await getSupabase().rpc(fn, args)
    if (e) setError(roomError(e.message))
    await load()
    onChanged()
    setBusy(false)
    return e ? null : (data as unknown) ?? true
  }

  const removeDoc = async (d: RoomDoc) => {
    if (!window.confirm(`Удалить «${d.title}»? Это попадёт в историю.`)) return
    const path = await run('event_room_delete_doc', { p_doc: d.id })
    if (typeof path === 'string' && path) await getSupabase().storage.from(ROOM_BUCKET).remove([path])
    await load()
  }

  if (!docs) return null

  const estimates = docs.filter((d) => d.kind === 'estimate')
  const links = docs.filter((d) => d.kind === 'link')
  const pics = docs.filter((d) => d.kind === 'image')
  const canDelete = (d: RoomDoc) => role === 'owner' || d.created_by === userId

  return (
    <section className={`${cardCls} p-5 space-y-4`}>
      <div className="text-[11px] uppercase tracking-[0.2em] text-amber-400">Документы</div>

      {deal && (
        <div className="space-y-2">
          {(deal.price || deal.priceLabel) && (
            <Row title="Согласованная цена" sub={deal.deposit ? `Предоплата: ${deal.deposit}` : 'из заявки'}>
              <span className="text-amber-200 font-medium whitespace-nowrap">{deal.price ? euro(deal.price) : deal.priceLabel}</span>
            </Row>
          )}
          {deal.cancellation && <p className="text-xs text-zinc-500">Отмена и перенос: {deal.cancellation}</p>}
          {deal.agreement !== 'none' && (
            <Row title="Соглашение" sub={deal.agreement === 'signed' ? 'Подписано обеими сторонами' : 'Ждёт подписи клиента'}>
              <Link
                href={`/dashboard/agreement/${room.request_id}`}
                className={`text-xs px-3 py-1 rounded-full border ${
                  deal.agreement === 'signed' ? 'border-emerald-500/40 text-emerald-300' : 'border-amber-500/40 text-amber-200'
                }`}
              >
                {deal.agreement === 'signed' ? '✓ Открыть' : 'Открыть'}
              </Link>
            </Row>
          )}
        </div>
      )}

      {missing ? (
        <p className="text-xs text-zinc-500">{ROOM_DOCS_SQL_HINT}</p>
      ) : (
        <>
          {estimates.map((d) => (
            <div key={d.id} className="rounded-2xl border border-zinc-800 p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="text-sm text-zinc-100">{d.title}</div>
                <div className="text-amber-200 font-medium whitespace-nowrap">{euro(d.total)}</div>
              </div>
              <ul className="text-xs text-zinc-400 space-y-1">
                {(d.lines || []).map((l, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span>{l.title}</span>
                    <span className="font-mono text-zinc-300">{euro(l.amount)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Approve on={Boolean(d.client_ok_at)} mine={isClient && !busy} label="Клиент" onClick={() => run('event_room_tick_doc', { p_doc: d.id, p_done: !d.client_ok_at })} />
                <Approve on={Boolean(d.spec_ok_at)} mine={isSpec && !busy} label="Специалист" onClick={() => run('event_room_tick_doc', { p_doc: d.id, p_done: !d.spec_ok_at })} />
                {isSpec && canDelete(d) && (
                  <button type="button" className="text-xs text-zinc-500 hover:text-amber-200 ml-auto" onClick={() => (setEditing(d), setMode('estimate'))}>
                    изменить
                  </button>
                )}
                {canDelete(d) && !(d.client_ok_at && d.spec_ok_at) && (
                  <button type="button" className="text-xs text-zinc-600 hover:text-red-400" onClick={() => removeDoc(d)}>
                    удалить
                  </button>
                )}
              </div>
            </div>
          ))}

          {links.map((d) => (
            <Row key={d.id} title={d.title} sub={CATEGORY_LABEL[d.category] || 'Ссылка'}>
              <a href={d.url || '#'} target="_blank" rel="noopener noreferrer nofollow" className={btnGhost}>
                Открыть
              </a>
              {canDelete(d) && (
                <button type="button" aria-label="Удалить" className="text-zinc-600 hover:text-red-400 text-sm px-1" onClick={() => removeDoc(d)}>
                  ×
                </button>
              )}
            </Row>
          ))}

          {pics.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {pics.map((d) => (
                <div key={d.id} className="relative group aspect-square rounded-xl overflow-hidden bg-zinc-800">
                  {d.file_path && images[d.file_path] && (
                    <a href={images[d.file_path]} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={images[d.file_path]} alt={d.title} loading="lazy" className="w-full h-full object-cover" />
                    </a>
                  )}
                  {canDelete(d) && (
                    <button
                      type="button"
                      aria-label="Удалить картинку"
                      onClick={() => removeDoc(d)}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-zinc-200 text-xs opacity-0 group-hover:opacity-100 focus:opacity-100"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {estimates.length + links.length + pics.length === 0 && !deal && (
            <p className="text-sm text-zinc-500">Смета, договор и референсы появятся здесь.</p>
          )}

          {error && <p className="text-sm text-red-400">{error}</p>}

          {mode === 'estimate' && (
            <EstimateForm
              doc={editing}
              busy={busy}
              onCancel={() => (setMode(''), setEditing(null))}
              onSave={async (title, lines) => {
                const ok = await run('event_room_save_estimate', { p_room: room.id, p_doc: editing?.id || null, p_title: title, p_lines: lines })
                if (ok) {
                  setMode('')
                  setEditing(null)
                }
              }}
            />
          )}
          {mode === 'link' && (
            <LinkForm
              busy={busy}
              onCancel={() => setMode('')}
              onSave={async (category, title, url) => {
                const ok = await run('event_room_add_link', { p_room: room.id, p_category: category, p_title: title, p_url: url })
                if (ok) setMode('')
              }}
            />
          )}

          {role && !mode && (
            <div className="flex flex-wrap gap-2 pt-1">
              {isSpec && (
                <button type="button" className={btnAmber} onClick={() => setMode('estimate')}>
                  + Смета
                </button>
              )}
              <button type="button" className={btnGhost} onClick={() => setMode('link')}>
                + Ссылка
              </button>
              <ImageUpload
                roomId={room.id}
                disabled={busy || pics.length >= ROOM_MAX_IMAGES}
                left={ROOM_MAX_IMAGES - pics.length}
                onError={setError}
                onUploaded={async (path, title) => {
                  const ok = await run('event_room_add_image', { p_room: room.id, p_path: path, p_title: title })
                  if (!ok) await getSupabase().storage.from(ROOM_BUCKET).remove([path])
                }}
              />
            </div>
          )}
          <p className="text-xs text-zinc-600">
            Договор удобно хранить в PDF на Google Диске и добавить ссылкой. Картинок можно {ROOM_MAX_IMAGES}, они сжимаются и
            удаляются через 60 дней после праздника.
          </p>
        </>
      )}
    </section>
  )
}

function Row({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 border-t border-zinc-800/70 first:border-t-0">
      <div className="min-w-0">
        <div className="text-sm text-zinc-200 truncate">{title}</div>
        {sub && <div className="text-xs text-zinc-500 truncate">{sub}</div>}
      </div>
      <div className="flex items-center gap-1 shrink-0">{children}</div>
    </div>
  )
}

function Approve({ on, mine, label, onClick }: { on: boolean; mine: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={!mine}
      onClick={onClick}
      aria-pressed={on}
      className={`text-xs px-3 py-1 rounded-full border transition ${
        on ? 'border-emerald-500/50 bg-emerald-900/40 text-emerald-300' : 'border-zinc-700 text-zinc-500'
      } ${mine ? 'hover:border-amber-400 cursor-pointer' : 'cursor-default'}`}
    >
      {on ? '✓ ' : ''}
      {label}
      {on ? ': согласовано' : ': ждём'}
    </button>
  )
}

type Line = { title: string; amount: string }

function EstimateForm({
  doc,
  busy,
  onCancel,
  onSave,
}: {
  doc: RoomDoc | null
  busy: boolean
  onCancel: () => void
  onSave: (title: string, lines: { title: string; amount: number }[]) => void
}) {
  const [title, setTitle] = useState(doc?.title || 'Смета')
  const [lines, setLines] = useState<Line[]>(
    doc?.lines?.length ? doc.lines.map((l) => ({ title: l.title, amount: String(l.amount) })) : [{ title: '', amount: '' }]
  )
  const total = lines.reduce((s, l) => s + (parseFloat(l.amount.replace(',', '.')) || 0), 0)
  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  return (
    <div className="rounded-2xl border border-amber-500/30 p-4 space-y-3">
      <label className="block">
        <span className={labelCls}>Название</span>
        <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
      </label>
      <div className="space-y-2">
        {lines.map((l, i) => (
          <div key={i} className="flex gap-2">
            <input className={inputCls} placeholder="Что входит" value={l.title} onChange={(e) => set(i, { title: e.target.value })} maxLength={200} />
            <input className={`${inputCls} !w-28`} inputMode="decimal" placeholder="€" value={l.amount} onChange={(e) => set(i, { amount: e.target.value })} />
          </div>
        ))}
        <button type="button" className="text-xs text-amber-300" onClick={() => setLines((ls) => [...ls, { title: '', amount: '' }])}>
          + строка
        </button>
      </div>
      <div className="text-sm text-zinc-300">Итого: <span className="text-amber-200">{euro(total)}</span></div>
      {doc && (doc.client_ok_at || doc.spec_ok_at) && (
        <p className="text-xs text-zinc-500">После изменения смету нужно будет согласовать заново.</p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          className={btnPrimary}
          onClick={() =>
            onSave(
              title,
              lines.filter((l) => l.title.trim()).map((l) => ({ title: l.title.trim(), amount: parseFloat(l.amount.replace(',', '.')) || 0 }))
            )
          }
        >
          Сохранить
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  )
}

function LinkForm({ busy, onCancel, onSave }: { busy: boolean; onCancel: () => void; onSave: (category: string, title: string, url: string) => void }) {
  const [category, setCategory] = useState('reference')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  return (
    <div className="rounded-2xl border border-zinc-700 p-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        {(['reference', 'contract', 'other'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={`text-xs px-3 py-1.5 rounded-full border ${category === c ? 'border-amber-500 text-amber-200' : 'border-zinc-700 text-zinc-400'}`}
          >
            {c === 'reference' ? 'Референсы' : c === 'contract' ? 'Договор' : 'Другое'}
          </button>
        ))}
      </div>
      <input className={inputCls} placeholder="Название, например «Доска Pinterest»" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
      <input className={inputCls} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={1000} inputMode="url" />
      <div className="flex gap-2">
        <button type="button" disabled={busy || !url.trim()} className={btnPrimary} onClick={() => onSave(category, title, url.trim())}>
          Добавить
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>
          Отмена
        </button>
      </div>
    </div>
  )
}

function ImageUpload({
  roomId,
  disabled,
  left,
  onError,
  onUploaded,
}: {
  roomId: string
  disabled: boolean
  left: number
  onError: (s: string) => void
  onUploaded: (path: string, title: string) => Promise<void>
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const pick = async (file: File | undefined) => {
    if (!file) return
    setLoading(true)
    onError('')
    try {
      // 1280 px по большей стороне, JPEG ~70%: обычно 100–200 КБ
      const small = await toJpeg(file, 1280, 0.72)
      const path = `${roomId}/${crypto.randomUUID()}.jpg`
      const { error } = await getSupabase().storage.from(ROOM_BUCKET).upload(path, small, { contentType: 'image/jpeg', upsert: false })
      if (error) throw error
      await onUploaded(path, file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Референс')
    } catch (e) {
      onError(roomError(e instanceof Error ? e.message : String(e)))
    } finally {
      setLoading(false)
      if (ref.current) ref.current.value = ''
    }
  }
  return (
    <>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" disabled={disabled || loading} className={btnGhost} onClick={() => ref.current?.click()}>
        {loading ? 'Загружаем…' : `+ Картинка${left > 0 ? ` (ещё ${left})` : ''}`}
      </button>
    </>
  )
}

export function RoomGallery({ room, role, onChanged }: { room: EventRoom; role: string | null; onChanged: () => void }) {
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState(room.gallery_url || '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (room.gallery_url === undefined) return null
  const save = async () => {
    setBusy(true)
    setError('')
    const { error: e } = await getSupabase().rpc('event_room_set_gallery', { p_room: room.id, p_url: url.trim() || null })
    setBusy(false)
    if (e) return setError(roomError(e.message))
    setEditing(false)
    onChanged()
  }
  const groupName = `${room.title} · фото и видео`
  return (
    <section className={`${cardCls} p-5 space-y-3`}>
      <div className={sectionTitle}>Галерея после праздника</div>
      {room.gallery_url && !editing ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-zinc-300">Фото и видео праздника. Ссылкой можно поделиться с гостями.</p>
          <a href={room.gallery_url} target="_blank" rel="noopener noreferrer nofollow" className={btnAmber}>
            Открыть
          </a>
        </div>
      ) : (
        <p className="text-sm text-zinc-400">
          Специалисты выкладывают фото и видео в одно место, а вы делитесь ссылкой с гостями. Мы ничего не храним у себя: создайте
          группу в Telegram или общий альбом Google Фото и вставьте ссылку.
        </p>
      )}
      {editing ? (
        <div className="space-y-2">
          <input className={inputCls} placeholder="https://t.me/+… или https://photos.app.goo.gl/…" value={url} onChange={(e) => setUrl(e.target.value)} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} className={btnPrimary} onClick={save}>
              Сохранить
            </button>
            <button type="button" className={btnGhost} onClick={() => setEditing(false)}>
              Отмена
            </button>
          </div>
          <p className="text-xs text-zinc-600">
            Telegram: «Новая группа» → название «{groupName}» → в настройках группы «Пригласить по ссылке» → скопируйте ссылку.
          </p>
        </div>
      ) : (
        role && (
          <button type="button" className="text-xs text-zinc-500 hover:text-amber-200" onClick={() => setEditing(true)}>
            {room.gallery_url ? 'Изменить ссылку' : '+ Добавить ссылку на галерею'}
          </button>
        )
      )}
      {error && <p className="text-sm text-red-400">{error}</p>}
    </section>
  )
}
