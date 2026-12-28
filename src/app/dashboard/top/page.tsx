'use client'

// Кабинет → Топ: статус, что даёт Топ, цена и как подключить, статистика анкеты.
// Оплаты на сайте пока нет: Топ включает администратор после оплаты.
import Link from 'next/link'
import {
  TOP_PRICE_MONTH,
  TOP_PRICE_YEAR,
  daysLeft,
  formatDate,
  hasPaidTop,
  isPro,
  isTop,
  whatsappLink,
} from '@/lib/membership'
import { Benefit, Card, CardTitle, ClubPage, Loading, StatsPanel, useRequireUser } from '@/components/club/ui'
import Icon from '@/components/ui/Icon'

export default function TopPage() {
  const { loading, user } = useRequireUser()
  if (loading || !user) return <Loading />
  if (user.role !== 'specialist') {
    return (
      <ClubPage title="Топ" subtitle="Кабинет специалиста">
        <Card>
          <p className="text-sm text-zinc-300">Топ доступен специалистам с анкетой в каталоге.</p>
        </Card>
      </ClubPage>
    )
  }

  const m = user.membership
  const pro = isPro(m)
  const top = isTop(m)
  const paid = hasPaidTop(m)
  const left = daysLeft(m?.top_until)
  const askText = `Здравствуйте! Хочу подключить Топ на AZUKITA PRO. Мой профиль: ${user.full_name || ''}`

  return (
    <ClubPage title="⭐ Топ" subtitle="Кабинет специалиста · Топ">
      {/* Статус */}
      <Card gold={top}>
        <CardTitle>Мой статус</CardTitle>
        {pro ? (
          <p className="text-sm text-zinc-200 leading-relaxed">
            <Icon name="crown" className="az-ii" /> Вы участник AZUKITA PRO, поэтому Топ у вас включён бесплатно, пока вы в клубе (до{' '}
            <b className="text-amber-200">{formatDate(m?.pro_until)}</b>).
          </p>
        ) : paid ? (
          <div className="space-y-2">
            <p className="text-sm text-zinc-200">
              <Icon name="task" className="az-ii" /> Топ включён до <b className="text-amber-200">{formatDate(m?.top_until)}</b>
              <span className="text-zinc-400"> · осталось {left} дн.</span>
            </p>
            {left <= 7 && (
              <p className="text-xs text-amber-300">Скоро закончится. Чтобы продлить, напишите администратору.</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-zinc-300">Топ сейчас не подключён. Ваша анкета в каталоге показывается в общем порядке.</p>
        )}
      </Card>

      {/* Статистика */}
      <Card>
        <CardTitle>📊 Статистика анкеты</CardTitle>
        {top ? (
          <StatsPanel />
        ) : (
          <p className="text-sm text-zinc-400 leading-relaxed">
            Сколько людей открыли вашу анкету, нажали «Написать» и отправили заявку. Цифры копятся уже сейчас, а увидеть их
            можно после подключения Топа, в том числе за прошлые месяцы.
          </p>
        )}
      </Card>

      {/* Что даёт */}
      <Card>
        <CardTitle>Что даёт Топ</CardTitle>
        <ul className="grid md:grid-cols-2 gap-4">
          <Benefit icon="🔝" title="Выше в каталоге" text="Анкета стоит выше обычных в каталоге и в подборках по категориям из планера праздника." />
          <Benefit icon="⚡" title="Тендеры на 24 часа раньше" text="Новые тендеры вашей категории вы видите первыми, сутки до остальных специалистов." />
          <Benefit icon="📊" title="Статистика" text="Просмотры анкеты, клики «Написать» и заявки за неделю, месяц и год." />
          <Benefit icon="🏠" title="Место на главной" text="Анкета по очереди появляется в блоке «Рекомендуем» на главной странице." />
          <Benefit icon="⭐" title="Плашка «Топ»" text="Золотая рамка и плашка «Топ» в каталоге и на вашей анкете." />
        </ul>
        <p className="text-xs text-zinc-500">Топ не влияет на оценки и отзывы: их оставляют только реальные клиенты.</p>
      </Card>

      {/* Цена и как подключить */}
      {!pro && (
        <Card gold>
          <CardTitle>Цена</CardTitle>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5">
              <div className="text-3xl font-light text-amber-100">{TOP_PRICE_MONTH} €</div>
              <div className="text-xs text-zinc-400 mt-1">в месяц</div>
            </div>
            <div className="rounded-2xl border border-amber-500/40 bg-zinc-950/60 p-5 relative">
              <span className="absolute -top-2.5 right-4 px-2 py-0.5 rounded-full bg-emerald-400 text-zinc-950 text-[9px] font-bold uppercase tracking-wider">
                2 месяца в подарок
              </span>
              <div className="text-3xl font-light text-amber-100">{TOP_PRICE_YEAR} €</div>
              <div className="text-xs text-zinc-400 mt-1">в год</div>
            </div>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Это стартовая цена для первых участников: кто подключил Топ сейчас, сохранит её и при продлении.
          </p>
          <div className="space-y-2 text-sm text-zinc-300">
            <div className="font-medium text-zinc-100">Как подключить</div>
            <ol className="list-decimal pl-5 space-y-1 text-xs text-zinc-400">
              <li>Напишите администратору AZUKITA и выберите месяц или год.</li>
              <li>Оплатите удобным способом, который подскажет администратор.</li>
              <li>Администратор включит Топ, и здесь появится дата окончания. Когда срок выйдет, Топ отключится сам.</li>
            </ol>
          </div>
          <a
            href={whatsappLink(askText)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition"
          >
            {paid ? 'Продлить Топ' : 'Подключить Топ'} · написать администратору
          </a>
        </Card>
      )}

      <p className="text-xs text-zinc-500">
        Следующая ступень: <Link href="/dashboard/pro" className="text-amber-300 hover:underline">клуб AZUKITA PRO</Link>, только по
        приглашению, Топ в нём бесплатно.
      </p>
    </ClubPage>
  )
}
