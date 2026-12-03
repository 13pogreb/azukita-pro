'use client'

// Кабинет → Закрытые проекты: тендеры с пометкой «только PRO». Отклик — на обычной странице тендера.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import { isPro } from '@/lib/membership'
import { effectiveStatus, formatEuro, formatEventDate, timeLeft, TENDER_STATUS_LABELS, type Tender } from '@/lib/tenders'
import { SPECIALIST_CATEGORIES } from '@/lib/categories'
import { Card, CardTitle, ClubOnly, ClubPage, Loading, MissingSql, useRequireUser } from '@/components/club/ui'

const categoryLabel = (v: string) => SPECIALIST_CATEGORIES.find((c) => c.value === v)?.label || v

export default function ClosedProjectsPage() {
  const { loading, user } = useRequireUser()
  const allowed = Boolean(user?.is_admin) || (user?.role === 'specialist' && isPro(user?.membership))
  const [items, setItems] = useState<Tender[] | null>(null)
  const [sqlMissing, setSqlMissing] = useState(false)

  useEffect(() => {
    if (!allowed) return
    getSupabase()
      .from('quick_tenders')
      .select('*')
      .eq('pro_only', true)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }: { data: Tender[] | null; error: unknown }) => {
        if (error) setSqlMissing(true)
        setItems(data || [])
      })
  }, [allowed])

  if (loading || !user) return <Loading />

  return (
    <ClubPage title="🔒 Закрытые проекты" subtitle="PRO-клуб · только для участников">
      {!allowed ? (
        <ClubOnly />
      ) : (
        <>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Крупные заказы, которые приходят напрямую в AZUKITA: корпоративы, свадьбы, фестивали. Их видят только участники клуба,
            любой категории. Откройте проект, предложите цену и пару слов о себе, как в обычном тендере.
          </p>
          {sqlMissing && <MissingSql />}
          {items === null ? (
            <Loading />
          ) : items.length === 0 ? (
            <Card>
              <p className="text-sm text-zinc-400">
                Сейчас закрытых проектов нет. Когда появится новый, мы пришлём уведомление в Telegram (если он подключён в кабинете).
              </p>
            </Card>
          ) : (
            <div className="grid gap-4">
              {items.map((t) => {
                const status = effectiveStatus(t)
                return (
                  <Link key={t.id} href={`/tenders/${t.id}`} className="block group">
                    <Card className="group-hover:border-amber-500/50 transition">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <CardTitle>{categoryLabel(t.category)}</CardTitle>
                        <span className="text-[10px] uppercase tracking-widest text-zinc-400">
                          {TENDER_STATUS_LABELS[status]}
                          {status === 'open' ? ` · ${timeLeft(t.expires_at)}` : ''}
                        </span>
                      </div>
                      <div className="text-lg font-light text-zinc-100">
                        {formatEventDate(t.event_date)} · {t.location}
                      </div>
                      <p className="text-sm text-zinc-400 line-clamp-3 whitespace-pre-line">{t.description}</p>
                      <div className="text-xs text-zinc-500">
                        Бюджет: <span className="text-zinc-200">{formatEuro(t.budget)}</span>
                      </div>
                    </Card>
                  </Link>
                )
              })}
            </div>
          )}
        </>
      )}
    </ClubPage>
  )
}
