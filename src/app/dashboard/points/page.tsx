'use client'

// Кабинет клиента → Мои баллы: сколько баллов накоплено у каждого специалиста.
import { useEffect, useState } from 'react'
import { MyPoints } from '@/components/Loyalty'
import { Card, ClubPage, Loading, useRequireUser } from '@/components/club/ui'
import { getSupabase } from '@/lib/useCurrentUser'
import type { LoyaltyEntry, LoyaltyProgram } from '@/lib/loyalty'

type Data = {
  entries: LoyaltyEntry[]
  programs: Record<string, LoyaltyProgram>
  names: Record<string, string>
  telegram: boolean
}

export default function PointsPage() {
  const { loading, user } = useRequireUser()
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!user) return
    const supabase = getSupabase()
    const load = async () => {
      const { data: ledger, error } = await supabase
        .from('loyalty_ledger')
        .select('*')
        .eq('client_id', user.id)
        .order('created_at', { ascending: false })
      if (error) {
        setFailed(true)
        return
      }
      const entries = (ledger || []) as LoyaltyEntry[]
      const ids = [...new Set(entries.map((e) => e.specialist_id))]
      const [programsRes, namesRes, tg] = await Promise.all([
        ids.length
          ? supabase.from('loyalty_programs').select('specialist_id, enabled, percent').in('specialist_id', ids)
          : Promise.resolve({ data: [] }),
        ids.length ? supabase.from('profiles').select('id, full_name').in('id', ids) : Promise.resolve({ data: [] }),
        fetch('/api/telegram/link', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ])
      const programs: Record<string, LoyaltyProgram> = {}
      ;((programsRes.data || []) as LoyaltyProgram[]).forEach((p) => (programs[p.specialist_id] = p))
      const names: Record<string, string> = {}
      ;((namesRes.data || []) as { id: string; full_name: string | null }[]).forEach((n) => {
        if (n.full_name) names[n.id] = n.full_name
      })
      setData({ entries, programs, names, telegram: Boolean(tg?.available) })
    }
    void load()
  }, [user])

  if (loading || !user) return <Loading />

  return (
    <ClubPage title="💎 Мои баллы" subtitle="Кабинет · баллы за заказы">
      {failed ? (
        <Card>
          <p className="text-sm text-zinc-300">Не удалось загрузить баллы. Обновите страницу чуть позже.</p>
        </Card>
      ) : !data ? (
        <Loading />
      ) : (
        <MyPoints entries={data.entries} specialistNames={data.names} programs={data.programs} telegramHint={data.telegram} />
      )}
    </ClubPage>
  )
}
