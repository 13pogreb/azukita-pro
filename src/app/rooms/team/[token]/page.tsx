'use client'

// Приглашение специалиста в команду праздника: /rooms/team/<код>.
// Специалист с аккаунтом сразу попадает в комнату, новый — регистрируется как специалист. SQL: supabase/event-rooms-team.sql
import Link from 'next/link'
import { Suspense, use, useEffect, useState } from 'react'
import { Loading } from '@/components/club/ui'
import { btnPrimary, cardCls, sectionTitle } from '@/components/planner/ui'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import { isUuid } from '@/lib/referrals'
import { formatRoomDate, roomError } from '@/lib/eventRooms'

type Invite = { title: string; event_date: string | null; city: string | null; owner_id: string; owner_name: string | null }

function TeamInviteContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const { loading, user } = useCurrentUser()
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      if (!isUuid(token)) {
        setInvite(null)
        return
      }
      const { data } = await getSupabase().rpc('event_room_team_invite', { p_token: token })
      setInvite(((data || []) as Invite[])[0] || null)
    }
    void load()
  }, [token])

  // Специалиста с аккаунтом сразу добавляем в команду
  useEffect(() => {
    if (!user || !invite || user.role !== 'specialist') return
    const join = async () => {
      const { data, error: e } = await getSupabase().rpc('join_event_room_team', { p_token: token })
      if (e || !data) return setError(roomError(e?.message))
      window.location.replace(`/rooms/${data as string}`)
    }
    void join()
  }, [user, invite, token])

  if (invite === undefined || loading) return <Loading />
  const next = encodeURIComponent(`/rooms/team/${token}`)

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10 flex items-center justify-center">
      <div className={`${cardCls} max-w-lg w-full p-6 md:p-8 space-y-5`}>
        {!invite ? (
          <>
            <div className="text-xl text-amber-100">Приглашение не найдено</div>
            <p className="text-sm text-zinc-400">{roomError('ROOM_NOT_FOUND')}</p>
          </>
        ) : (
          <>
            <div className={sectionTitle}>Приглашение в команду праздника</div>
            <div>
              <h1 className="text-2xl font-light text-amber-100">{invite.title}</h1>
              <p className="text-sm text-zinc-400 mt-1">
                {[invite.event_date && formatRoomDate(invite.event_date, true), invite.city].filter(Boolean).join(' · ')}
              </p>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">
              <span className="text-zinc-100">{invite.owner_name || 'Коллега'}</span> собирает команду на этот праздник и зовёт вас.
              В комнате праздника общий чат с клиентом и командой, договорённости с галочками и напоминания о сроках.
            </p>
            {error && <p className="text-sm text-red-400">{error}</p>}
            {user ? (
              user.role === 'specialist' ? (
                !error && <p className="text-sm text-zinc-500">Открываем комнату…</p>
              ) : (
                <p className="text-sm text-amber-200">Это приглашение для специалистов. Войдите в аккаунт специалиста.</p>
              )
            ) : (
              <div className="flex flex-wrap gap-3">
                <Link href={`/auth?mode=signup&role=specialist&next=${next}`} className={btnPrimary}>
                  Зарегистрироваться как специалист
                </Link>
                <Link href={`/auth?next=${next}`} className="inline-flex items-center px-4 text-sm text-zinc-300 hover:text-amber-200">
                  У меня есть аккаунт
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  )
}

export default function TeamInvitePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <TeamInviteContent params={params} />
    </Suspense>
  )
}
