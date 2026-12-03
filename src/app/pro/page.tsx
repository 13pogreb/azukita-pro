import type { Metadata } from 'next'
import Link from 'next/link'
import Footer from '@/components/Footer'

export const metadata: Metadata = {
  title: 'AZUKITA PRO — закрытый клуб',
  description:
    'Больше, чем членство. Закрытый клуб лучших event-специалистов Испании, только по приглашению: закрытые проекты, сильное окружение, совместные мероприятия и продвижение.',
  alternates: { canonical: '/pro' },
  openGraph: {
    title: 'AZUKITA PRO — больше, чем членство',
    description: 'Закрытый клуб лучших event-специалистов Испании. Только по приглашению.',
    url: '/pro',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
}

const ONLINE = [
  { icon: '👑', title: 'Золотая плашка PRO', text: 'В каталоге и на анкете. Плюс Топ бесплатно, пока участник в клубе.' },
  { icon: '🔒', title: 'Закрытые проекты', text: 'Крупные заказы, которые приходят в AZUKITA, сначала видят только участники клуба.' },
  { icon: '🤝', title: 'Участники клуба', text: 'Контакты коллег и запрос на сотрудничество в один клик, чтобы собрать команду под мероприятие.' },
  { icon: '📊', title: 'Статистика', text: 'Просмотры анкеты, клики по контактам и заявки за неделю, месяц и год.' },
  { icon: '🪪', title: 'Карта участника', text: 'Цифровая карта с личным номером и QR-кодом на публичную анкету.' },
]

const OFFLINE = [
  { icon: '✈️', title: 'Закрытый Telegram', text: 'Новости клуба, общий чат, заказы и группы по городам: Валенсия, Аликанте, Бенидорм, Торревьеха.' },
  { icon: '🍷', title: 'Встречи клуба', text: 'Раз в месяц в ресторане: знакомства, разговоры о рынке, обмен контактами.' },
  { icon: '📸', title: 'В центре внимания', text: 'Публикации и интервью в Instagram AZUKITA и в рассылке клиентам.' },
  { icon: '🎁', title: 'Скидки у партнёров', text: 'Аренда техники, студии, печать и другие инструменты для работы.' },
  { icon: '🎓', title: 'Мастер-классы', text: 'Разборы мероприятий, маркетинг, работа с клиентами и ценообразование.' },
  { icon: '🏆', title: 'Премия AZUKITA Awards', text: 'В будущем: ежегодная премия для лучших event-специалистов региона.' },
]

const RULES = [
  'Вход только по личному приглашению AZUKITA. Деньгами членство не купить.',
  'Первый год участия для приглашённых бесплатный.',
  'Статус подтверждается раз в год, чтобы клуб оставался клубом лучших.',
  'Клиента, который пришёл от AZUKITA, не уводят в обход платформы.',
  'Кто выходит из клуба, теряет доступ к Telegram и закрытым проектам.',
]

export default function ProPage() {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col">
      <div className="flex-1 w-full max-w-5xl mx-auto px-5 py-10 md:py-16 space-y-16">
        {/* Главный экран */}
        <section className="relative overflow-hidden rounded-[2rem] border border-amber-400/40 bg-[radial-gradient(circle_at_30%_0%,#3b2f12_0%,#141210_50%,#0a0a0a_100%)] px-6 py-14 md:px-14 md:py-20 text-center space-y-6">
          <div className="text-[10px] md:text-xs uppercase tracking-[0.4em] text-amber-200/80">Закрытый клуб · Только по приглашению</div>
          <h1 className="text-4xl md:text-6xl font-light tracking-wide text-amber-100">AZUKITA PRO</h1>
          <p className="text-2xl md:text-3xl font-light tracking-[0.15em] text-zinc-100 uppercase">Больше, чем членство.</p>
          <p className="text-sm md:text-base text-amber-100/80 leading-relaxed">
            Место, где свои. Связи, чтобы расти. Возможности, чтобы создавать.
          </p>
          <p className="text-sm text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Мы объединяем тех, кто создаёт исключительные события.
          </p>
          <div className="pt-2 text-[10px] md:text-xs uppercase tracking-[0.3em] text-amber-300/80">Закрытый клуб профессионалов event-индустрии</div>
        </section>

        {/* Что это */}
        <section className="grid md:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 md:p-8 space-y-3">
            <div className="text-[10px] uppercase tracking-[0.3em] text-zinc-500">AZUKITA Community · Открыто для всех</div>
            <h2 className="text-xl font-light text-zinc-100">Сообщество профессионалов event-индустрии</h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Профессиональная экосистема event-индустрии Испании, объединяющая специалистов, компании, организаторов и творческие
              команды. Профиль, каталог, заявки, чат и CRM бесплатно для всех, кто прошёл модерацию.
            </p>
          </div>
          <div className="rounded-3xl border border-amber-400/50 bg-gradient-to-br from-amber-500/15 via-zinc-900/80 to-zinc-900/60 p-6 md:p-8 space-y-3">
            <div className="text-[10px] uppercase tracking-[0.3em] text-amber-300">AZUKITA PRO · Частный клуб</div>
            <h2 className="text-xl font-light text-amber-100">Закрытый клуб</h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Закрытое сообщество отобранных профессионалов, которые доказали свой уровень, обладают сильной репутацией и являются
              лицом AZUKITA. Только по персональному приглашению.
            </p>
          </div>
        </section>

        <Benefits title="Что даёт PRO на сайте" items={ONLINE} />
        <Benefits title="Что даёт PRO в реальной жизни" items={OFFLINE} />

        {/* Правила */}
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 md:p-10 space-y-5">
          <h2 className="text-sm uppercase tracking-[0.25em] text-amber-400">Правила клуба</h2>
          <ul className="space-y-3">
            {RULES.map((r) => (
              <li key={r} className="flex gap-3 text-sm text-zinc-300">
                <span className="text-amber-400">◆</span>
                {r}
              </li>
            ))}
          </ul>
          <p className="text-xs text-zinc-500 leading-relaxed">
            При отборе смотрим на качество работ, репутацию и отзывы, опыт, надёжность, профессиональную коммуникацию и вклад в
            индустрию.
          </p>
        </section>

        {/* Лестница */}
        <section className="text-center space-y-6">
          <h2 className="text-sm uppercase tracking-[0.25em] text-zinc-400">Путь специалиста на AZUKITA</h2>
          <div className="flex flex-col md:flex-row items-center justify-center gap-3 text-sm">
            <span className="px-5 py-2.5 rounded-full border border-blue-500/40 text-blue-300">✓ Проверен</span>
            <span className="text-zinc-600">→</span>
            <span className="px-5 py-2.5 rounded-full border border-amber-500/50 text-amber-300">⭐ Топ</span>
            <span className="text-zinc-600">→</span>
            <span className="px-5 py-2.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-zinc-950 font-bold">
              👑 AZUKITA PRO
            </span>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/#catalog" className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition">
              Каталог специалистов
            </Link>
            <Link href="/dashboard/pro" className="px-6 py-3 border border-amber-500/50 hover:border-amber-400 rounded-full text-xs uppercase tracking-wider text-amber-200 transition">
              Я специалист
            </Link>
          </div>
        </section>
      </div>
      <Footer />
    </main>
  )
}

function Benefits({ title, items }: { title: string; items: { icon: string; title: string; text: string }[] }) {
  return (
    <section className="space-y-5">
      <h2 className="text-sm uppercase tracking-[0.25em] text-amber-400 px-1">{title}</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((b) => (
          <div key={b.title} className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-2">
            <div className="text-2xl">{b.icon}</div>
            <div className="text-sm text-zinc-100 font-medium">{b.title}</div>
            <div className="text-xs text-zinc-400 leading-relaxed">{b.text}</div>
          </div>
        ))}
      </div>
    </section>
  )
}
