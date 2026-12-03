'use client'

// Кабинет → PRO-клуб. Участнику: карта участника, Telegram клуба, статистика, предложения о сотрудничестве.
// Остальным специалистам: что такое клуб и как в него попадают (только по приглашению).
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { getSupabase } from '@/lib/useCurrentUser'
import { daysLeft, formatDate, isPro, whatsappLink } from '@/lib/membership'
import { Benefit, Card, CardTitle, ClubPage, Loading, MissingSql, StatsPanel, useRequireUser } from '@/components/club/ui'
import MemberCard from '@/components/club/MemberCard'

interface Collab {
  id: string
  from_id: string
  to_id: string
  message: string
  created_at: string
}

export default function ProClubPage() {
  const { loading, user } = useRequireUser()
  if (loading || !user) return <Loading />
  const member = user.role === 'specialist' && isPro(user.membership)
  if (member) return <MemberView />
  return <OutsideView isAdmin={user.is_admin} isSpecialist={user.role === 'specialist'} />
}

function MemberView() {
  const { user } = useRequireUser()
  const [profile, setProfile] = useState<{ category: string | null; avatar_url: string | null } | null>(null)
  const [telegram, setTelegram] = useState<string | null | undefined>(undefined)
  const [sqlMissing, setSqlMissing] = useState(false)
  const [incoming, setIncoming] = useState<Collab[]>([])
  const [names, setNames] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!user) return
    const db = getSupabase()
    db.from('profiles')
      .select('category, avatar_url')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }: { data: { category: string | null; avatar_url: string | null } | null }) => setProfile(data))
    db.from('club_settings')
      .select('telegram_url')
      .maybeSingle()
      .then(({ data, error }: { data: { telegram_url: string | null } | null; error: unknown }) => {
        if (error) setSqlMissing(true)
        setTelegram(data?.telegram_url ?? null)
      })
    db.from('pro_collab_requests')
      .select('id, from_id, to_id, message, created_at')
      .eq('to_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(async ({ data }: { data: Collab[] | null }) => {
        const list = data || []
        setIncoming(list)
        const ids = [...new Set(list.map((c) => c.from_id))]
        if (ids.length) {
          const { data: profs } = await db.from('profiles').select('id, full_name').in('id', ids)
          const map: Record<string, string> = {}
          ;((profs || []) as { id: string; full_name: string | null }[]).forEach((p) => (map[p.id] = p.full_name || 'Участник'))
          setNames(map)
        }
      })
  }, [user])

  if (!user) return <Loading />
  const m = user.membership
  const left = daysLeft(m?.pro_until)

  return (
    <ClubPage title="👑 PRO-клуб" subtitle="AZUKITA PRO · Закрытый клуб">
      {sqlMissing && <MissingSql />}

      <div className="grid lg:grid-cols-[auto_1fr] gap-6 items-start">
        <MemberCard id={user.id} name={user.full_name} category={profile?.category ?? null} avatar={profile?.avatar_url ?? user.avatar_url} membership={m} />
        <Card>
          <CardTitle>Членство</CardTitle>
          <p className="text-sm text-zinc-300 leading-relaxed">
            Вы в клубе до <b className="text-amber-200">{formatDate(m?.pro_until)}</b>
            {left <= 30 && <span className="text-amber-300"> · осталось {left} дн.</span>}. Первый год участия бесплатный, Топ
            включён в PRO.
          </p>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Карту можно показать на встречах клуба и у партнёров. QR-код ведёт на вашу анкету. Статус подтверждается раз в год.
          </p>
          <Link href={`/specialist/${user.id}`} className="inline-block text-xs text-amber-300 hover:underline">
            Моя публичная анкета →
          </Link>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Link href="/dashboard/pro/projects" className="group">
          <Card className="h-full group-hover:border-amber-500/50 transition">
            <CardTitle>🔒 Закрытые проекты</CardTitle>
            <p className="text-sm text-zinc-400">Крупные заказы, которые приходят в AZUKITA. Сначала их видят только участники PRO.</p>
          </Card>
        </Link>
        <Link href="/dashboard/pro/members" className="group">
          <Card className="h-full group-hover:border-amber-500/50 transition">
            <CardTitle>🤝 Участники клуба</CardTitle>
            <p className="text-sm text-zinc-400">Контакты коллег и предложение о сотрудничестве в один клик, чтобы собрать команду под мероприятие.</p>
          </Card>
        </Link>
      </div>

      <Card gold>
        <CardTitle>✈️ Закрытый Telegram клуба</CardTitle>
        <p className="text-sm text-zinc-300">Закрытый чат участников клуба.</p>
        {telegram ? (
          <a
            href={telegram}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
          >
            Вступить в Telegram клуба
          </a>
        ) : telegram === null ? (
          <p className="text-xs text-zinc-500">Ссылка скоро появится здесь. Администратор добавит её вручную.</p>
        ) : null}
      </Card>

      <Card>
        <CardTitle>📩 Предложения о сотрудничестве</CardTitle>
        {incoming.length === 0 ? (
          <p className="text-sm text-zinc-500">Пока пусто. Когда коллега из клуба предложит совместный проект, он появится здесь.</p>
        ) : (
          <ul className="divide-y divide-zinc-800">
            {incoming.map((c) => (
              <li key={c.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <Link href={`/specialist/${c.from_id}`} className="text-amber-200 hover:underline font-medium">
                    {names[c.from_id] || 'Участник клуба'}
                  </Link>
                  <span className="text-zinc-500">{new Date(c.created_at).toLocaleDateString('ru-RU')}</span>
                </div>
                <p className="text-sm text-zinc-300 whitespace-pre-line">{c.message}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-zinc-500">
          Контакты отправителя есть в разделе <Link href="/dashboard/pro/members" className="text-amber-300 hover:underline">Участники клуба</Link>.
        </p>
      </Card>

      <Card>
        <CardTitle>📊 Статистика анкеты</CardTitle>
        <StatsPanel />
      </Card>

      <Card>
        <CardTitle>Клуб в реальной жизни</CardTitle>
        <ul className="grid md:grid-cols-2 gap-4">
          <Benefit icon="🍷" title="Встречи клуба" text="Встречи в ресторане: знакомства, разговоры о рынке, обмен контактами. Приглашения приходят в Telegram." />
          <Benefit icon="📸" title="В центре внимания" text="Публикации и интервью в Instagram и YouTube AZUKITA, рассылка клиентам, совместные рекламные кампании и бесплатный консультант по продвижению." />
          <Benefit icon="🤝" title="Привилегии у партнёров" text="Специальные условия на аренду техники, студии, печать и всё, что нужно для работы." />
          <Benefit icon="🎓" title="Мастер-классы" text="Онлайн и офлайн: разборы мероприятий, маркетинг, работа с клиентами и ценообразование." />
        </ul>
      </Card>
    </ClubPage>
  )
}

function OutsideView({ isAdmin, isSpecialist }: { isAdmin: boolean; isSpecialist: boolean }) {
  return (
    <ClubPage title="👑 PRO-клуб" subtitle="AZUKITA PRO · только по приглашению">
      {isAdmin && (
        <Card>
          <CardTitle>Администратору</CardTitle>
          <p className="text-sm text-zinc-300">Приглашать в PRO, включать Топ и задавать ссылку на Telegram клуба можно в админке.</p>
          <Link href="/admin/club" className="inline-block px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition">
            Топ и PRO в админке
          </Link>
        </Card>
      )}
      <Card gold>
        <div className="text-[10px] uppercase tracking-[0.35em] text-amber-200/80">Закрытый клуб · Только по приглашению</div>
        <h2 className="text-2xl font-light text-amber-100">Больше, чем членство.</h2>
        <p className="text-sm text-zinc-300 leading-relaxed">
          Закрытое сообщество отобранных профессионалов, которые доказали свой уровень, обладают сильной репутацией и являются лицом
          AZUKITA. Членство нельзя купить: приглашение выдаёт AZUKITA после проверки. Первый год участия бесплатный.
        </p>
        <Link href="/pro" className="inline-block text-xs text-amber-300 hover:underline">Подробнее о клубе →</Link>
      </Card>
      <Card>
        <CardTitle>Что получают участники</CardTitle>
        <ul className="grid md:grid-cols-2 gap-4">
          <Benefit icon="👑" title="Золотая плашка PRO" text="В каталоге и на анкете, плюс Топ бесплатно, пока вы в клубе." />
          <Benefit icon="🔒" title="Закрытые проекты" text="Крупные заказы, которые приходят в AZUKITA, сначала видят только PRO." />
          <Benefit icon="🤝" title="Участники клуба" text="Контакты коллег и запрос на сотрудничество в один клик." />
          <Benefit icon="📊" title="Статистика" text="Просмотры анкеты, клики «Написать» и заявки." />
          <Benefit icon="🪪" title="Карта участника" text="Цифровая карта с номером и QR-кодом на вашу анкету." />
          <Benefit icon="✈️" title="Закрытый Telegram" text="Закрытый чат участников клуба." />
        </ul>
      </Card>
      {isSpecialist && (
        <Card>
          <CardTitle>Как попасть в клуб</CardTitle>
          <p className="text-sm text-zinc-300 leading-relaxed">
            AZUKITA сама приглашает специалистов после проверки: смотрим качество работ, отзывы, опыт, надёжность и отношение к
            коллегам. Лучший способ попасть в клуб: качественно выполнять заказы через платформу и собирать отзывы. Если вас
            порекомендовал участник клуба, напишите нам.
          </p>
          <a
            href={whatsappLink('Здравствуйте! Меня рекомендовали в клуб AZUKITA PRO.')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block px-5 py-2.5 border border-amber-500/50 hover:border-amber-400 rounded-full text-xs uppercase tracking-wider text-amber-200 transition"
          >
            У меня есть рекомендация
          </a>
        </Card>
      )}
    </ClubPage>
  )
}
