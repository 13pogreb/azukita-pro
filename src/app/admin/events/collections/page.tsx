import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { requireAdmin } from '@/lib/server/events/auth'
import { COLLECTIONS, COLLECTION_KINDS, MIN_SOCIAL_ITEMS, rangeLabel } from '@/lib/eventCollections'
import { getCollection, collectionPost, collectionPath, collectionImagePath } from '@/lib/server/events/collections'
import CopyPost from './CopyPost'
async function Content(){
  await connection()
  if(await requireAdmin() instanceof Response)redirect('/admin/events')
  const rows=await Promise.all(COLLECTION_KINDS.map(k=>getCollection(k)))
  return <main className="max-w-6xl mx-auto px-4 py-8 text-zinc-100 space-y-6">
    <Link href="/admin/events" className="text-amber-300 text-sm">← Модерация афиши</Link>
    <h1 className="text-3xl font-semibold">Автоматические подборки</h1>
    <p className="text-zinc-400">Только одобренные будущие события. Для отправки нужно минимум {MIN_SOCIAL_ITEMS} разных мероприятий.</p>
    <p className="text-zinc-300">Автопубликация Telegram: {process.env.EVENTS_DIGEST_TG_ENABLED==='true'?'включена':'выключена'}.</p>
    <div className="grid lg:grid-cols-2 gap-5">{rows.map(c=><article key={c.kind} className="rounded-3xl border border-zinc-800 p-5 space-y-4">
      <h2 className="text-xl font-semibold text-amber-100">{COLLECTIONS[c.kind].title}</h2>
      <p className="text-sm text-zinc-400">{rangeLabel(c.range.from,c.range.to)} · {c.events.length} событий{c.error?' · Ошибка загрузки':c.events.length<MIN_SOCIAL_ITEMS?' · Недостаточно для автоотправки':''}</p>
      <div className="flex gap-4 flex-wrap text-sm text-amber-300"><Link href={collectionPath(c.kind,c.range.anchor)} target="_blank">Страница подборки ↗</Link>{c.events.length>0&&<a href={collectionImagePath(c)} target="_blank" rel="noreferrer">Открыть постер 1080 × 1350 ↗</a>}</div>
      {c.events.length>0&&<><CopyPost label="Telegram" text={collectionPost(c,'telegram')}/><CopyPost label="Instagram" text={collectionPost(c,'instagram')}/></>}
    </article>)}</div>
  </main>
}
export default function Page(){return <Suspense fallback={<p className="p-8">Загружаем подборки…</p>}><Content/></Suspense>}
