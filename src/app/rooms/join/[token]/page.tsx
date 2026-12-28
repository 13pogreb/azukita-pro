'use client'

// Приглашение в комнату праздника: /rooms/join/<код>.
// Гость видит, кто и на какой праздник зовёт, и регистрируется. Ссылка работает как реферальная:
// новый клиент становится «своим клиентом» специалиста (без комиссии). SQL: supabase/event-rooms.sql
import Link from 'next/link'
import { Suspense, use, useEffect, useState } from 'react'
import { Loading } from '@/components/club/ui'
import { btnPrimary, cardCls, sectionTitle } from '@/components/planner/ui'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import { REF_COOKIE, REF_COOKIE_DAYS, isUuid } from '@/lib/referrals'
import { formatRoomDate, roomError } from '@/lib/eventRooms'
import Icon from '@/components/ui/Icon'

type Invite = { title: string; event_date: string | null; city: string | null; owner_id: string; owner_name: string | null; has_client: boolean }

function JoinRoomContent({ params }: { params: Promise<{ token: string }> }) {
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
      const { data } = await getSupabase().rpc('event_room_invite', { p_token: token })
      const inv = ((data || []) as Invite[])[0] || null
      setInvite(inv)
      // Запоминаем специалиста, как по его реферальной ссылке (приглашение в комнату важнее старой ссылки)
      if (inv) {
        document.cookie = `${REF_COOKIE}=${inv.owner_id}; path=/; max-age=${REF_COOKIE_DAYS * 86400}; samesite=lax`
      }
    }
    void load()
  }, [token])

  // Вошедшего пользователя сразу пускаем в комнату
  useEffect(() => {
    if (!user || !invite) return
    const join = async () => {
      const { data, error: e } = await getSupabase().rpc('join_event_room', { p_token: token })
      if (e || !data) {
        setError(roomError(e?.message))
        return
      }
      window.location.replace(`/rooms/${data as string}`)
    }
    void join()
  }, [user, invite, token])

  if (invite === undefined || loading) return <Loading />

  const next = encodeURIComponent(`/rooms/join/${token}`)

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-4 md:p-10 flex items-center justify-center">
      <div className={`${cardCls} max-w-lg w-full p-6 md:p-8 space-y-5`}>
        {!invite ? (
          <>
            <div className="text-xl text-amber-100">Приглашение не найдено</div>
            <p className="text-sm text-zinc-400">{roomError('ROOM_NOT_FOUND')}</p>
            <Link href="/" className={btnPrimary}>
              На главную
            </Link>
          </>
        ) : (
          <>
            <div className={sectionTitle}>Приглашение в комнату праздника</div>
            <div>
              <h1 className="text-2xl font-light text-amber-100">{invite.title}</h1>
              <p className="text-sm text-zinc-400 mt-1">
                {[invite.event_date && formatRoomDate(invite.event_date, true), invite.city].filter(Boolean).join(' · ')}
              </p>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">
              <span className="text-zinc-100">{invite.owner_name || 'Ваш специалист'}</span> приглашает вас в общий кабинет
              праздника. Здесь вы вместе отмечаете договорённости галочками, видите сроки и получаете напоминания в Telegram.
              Если что-то пойдёт не так, вся история сохранена.
            </p>
            <ul className="text-sm text-zinc-400 space-y-1.5">
              <li><Icon name="check" className="az-ii" /> Договорённости, которые подтверждают обе стороны</li>
              <li><Icon name="check" className="az-ii" /> Сколько дней осталось и что сделать дальше</li>
              <li><Icon name="check" className="az-ii" /> Бесплатно, регистрация за минуту</li>
            </ul>
            {error && <p className="text-sm text-red-400">{error}</p>}
            {user ? (
              !error && <p className="text-sm text-zinc-500">Открываем комнату…</p>
            ) : invite.has_client ? (
              <p className="text-sm text-amber-200">
                В комнату уже вошёл клиент. Если это вы, войдите в свой аккаунт.
                <Link href={`/auth?next=${next}`} className="underline ml-1">
                  Войти
                </Link>
              </p>
            ) : (
              <div className="flex flex-wrap gap-3">
                <Link href={`/auth?mode=signup&role=client&next=${next}`} className={btnPrimary}>
                  Зарегистрироваться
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

export default function JoinRoomPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <JoinRoomContent params={params} />
    </Suspense>
  )
}
