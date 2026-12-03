import type { Metadata } from 'next'
import Footer from '@/components/Footer'

export const metadata: Metadata = {
  title: 'Правила и возможности сервиса',
  description:
    'Как работает AZUKITA PRO: сервис бесплатный, комиссия 10% после выполнения заказа. Что можно и чего нельзя, заявки, чат, CRM, Быстрый тендер, ProKonkurs и уведомления в Telegram.',
  alternates: { canonical: '/rules' },
  openGraph: {
    title: 'Правила и возможности | AZUKITA PRO',
    description: 'Сервис бесплатный, комиссия 10%. Правила для специалистов и клиентов и все возможности платформы.',
    url: '/rules',
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'AZUKITA PRO' }],
  },
}

type Feature = { title: string; text: string; points?: string[] }

const FEATURES: Feature[] = [
  {
    title: 'Каталог специалистов',
    text: 'Клиенты ищут ведущих, фотографов, музыкантов и других специалистов по категориям. Один специалист может быть в нескольких категориях.',
  },
  {
    title: 'Регистрация по инвайт-коду',
    text: 'Специалист регистрируется только с кодом приглашения. Клиенту код не нужен.',
  },
  {
    title: 'Модерация анкет',
    text: 'Новая анкета и изменения проверяются администратором. В каталоге видна только проверенная анкета.',
  },
  {
    title: 'Анкета и портфолио',
    text: 'Фото профиля, описание, цены, фото и видео работ. Телефон и e-mail скрыты от публики.',
  },
  {
    title: 'Заявки и чат',
    text: 'Клиент отправляет заявку со страницы специалиста. Дальше общение идёт во встроенном чате. Статусы заявки: новая → в работе → ожидает оплаты → оплачена → выполнена (или отменена).',
  },
  {
    title: 'CRM для специалистов',
    text: 'Все ваши клиенты и заказы в одном месте: таблица, доска со статусами и календарь с датами мероприятий.',
  },
  {
    title: 'Быстрый тендер',
    text: 'Клиент описывает мероприятие, дату, место и бюджет. Специалисты нужной категории присылают свою цену и короткое сообщение.',
    points: [
      'Минимальная ставка: 65% от бюджета клиента.',
      'Слепой выбор: клиент видит цену и текст, но не имя, пока не выберет исполнителя.',
      'Тендер открыт до 7 дней (или до даты мероприятия).',
      'Выбранный отклик сразу становится заявкой с комиссией 10%.',
    ],
  },
  {
    title: 'ProKonkurs',
    text: 'Магазин конкурсов, сценариев, квизов и шоу-программ от ведущих.',
    points: [
      'Сначала загрузите свой материал на свой Google Диск и укажите ссылку на него в товаре.',
      'Все игры и конкурсы проверяются на вредоносные ссылки, а ссылка должна быть рабочей и актуальной.',
      'Покупатель оплачивает напрямую автору. Как только оплата пришла, вы нажимаете «Оплачено», и указанная вами ссылка сразу открывается покупателю.',
      'Комиссия сайта 10%.',
    ],
  },
  {
    title: 'Кэшбэк (программа лояльности)',
    text: 'Специалист сам решает, участвовать ли, и выбирает процент: 1, 3, 5, 10 или 20%. Клиент получает кэшбэк баллами за заказы у этого специалиста и тратит их у него же.',
    points: [
      '1 балл = 1 € скидки.',
      'Баллы начисляются, когда специалист отмечает заказ «Выполнена».',
      'Списать баллы можно в активной заявке у того же специалиста. Если заявку отменили, баллы возвращаются.',
      'Скидку оплачивает специалист. Комиссия сайта 10% считается от суммы после скидки.',
      'Баланс виден в личном кабинете и в Telegram-боте по кнопке «💎 Мои баллы».',
    ],
  },
  {
    title: 'Плашки: Проверен, Топ, AZUKITA PRO',
    text: '✓ Проверен получают все, чья анкета прошла модерацию. ⭐ Топ можно купить: 10 € в месяц или 100 € в год (стартовая цена). 👑 AZUKITA PRO даётся только по приглашению, первый год бесплатно, Топ в него входит.',
    points: [
      'Топ: место выше в каталоге, тендеры на 24 часа раньше, статистика анкеты, место в блоке «Рекомендуем» на главной.',
      'PRO: закрытые проекты, каталог участников клуба с контактами, карта участника, закрытый Telegram, встречи клуба.',
      'Топ и PRO не влияют на оценки и отзывы: их оставляют только реальные клиенты.',
    ],
  },
  {
    title: 'Промо и акции',
    text: 'На главной странице показываются акции специалистов и партнёров. Добавить свою акцию или другую активность можно в кабинете, и это бесплатно. Это выгодно и вам, и сервису: так проще выделиться среди конкурентов.',
  },
  {
    title: 'Уведомления в Telegram',
    text: 'Подключите бота в кабинете, и вы будете сразу узнавать о новых заявках, сообщениях, тендерах и смене статусов.',
  },
]

const ALLOWED = [
  'Принимать заказы, которые пришли через сайт, и договариваться о деталях в чате.',
  'Ставить свою цену и менять её, когда нужно.',
  'Выбирать несколько категорий, если вы работаете в разных ролях.',
  'Показывать в портфолио свои настоящие работы.',
  'Продавать свои конкурсы и сценарии в ProKonkurs.',
  'Переходить в личные чаты или созваниваться с клиентом. Но в спорной ситуации мы принимаем только переписку из чата на платформе, поэтому важные договорённости (цена, дата, что входит в заказ) фиксируйте там. Мы рассчитываем на прозрачное ведение клиента.',
]

const FORBIDDEN = [
  'Уводить клиента с сайта, чтобы не платить комиссию. За это анкета блокируется.',
  'Публиковать чужие фото, видео и материалы.',
  'Указывать ложные цены, опыт и отзывы.',
  'Писать контакты (телефон, ссылки, мессенджеры) в описании анкеты, чтобы обойти платформу.',
  'Грубить, спамить и рассылать рекламу в чатах.',
  'Брать заказ и пропадать: если не можете, честно откажитесь в заявке.',
  'Передавать инвайт-код посторонним людям.',
]

const FOR_CLIENTS = [
  'Пользоваться сайтом бесплатно, комиссию платит специалист.',
  'Можно отправить заявку конкретному специалисту или создать Быстрый тендер и выбрать лучшее предложение.',
  'Оплата идёт специалисту напрямую, как вы договоритесь.',
  'Важные договорённости (цена, дата, что входит в заказ) фиксируйте в чате на сайте: в спорной ситуации учитывается только эта переписка.',
  'Если специалист нарушает правила, напишите администратору.',
]

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xl md:text-2xl font-light tracking-wide text-amber-100 mb-5">{children}</h2>
}

export default function RulesPage() {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col justify-between">
      <div className="px-4 py-8 md:p-16 space-y-12 max-w-4xl mx-auto w-full">
        <header className="border-b border-zinc-800 pb-8">
          <h1 className="text-3xl md:text-4xl font-light tracking-wide text-amber-100">Правила и возможности</h1>
          <p className="text-xs text-zinc-500 uppercase tracking-widest mt-2">Коротко и по делу: как работает сервис</p>
        </header>

        {/* Главное */}
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 md:p-8 space-y-4">
          <SectionTitle>Коротко о главном</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-zinc-950/60 border border-zinc-800 p-4">
              <p className="text-amber-300 text-lg font-medium">Сервис бесплатный</p>
              <p className="text-sm text-zinc-400 mt-1">Регистрация, анкета, заявки, чат, CRM и тендеры ничего не стоят.</p>
            </div>
            <div className="rounded-xl bg-zinc-950/60 border border-zinc-800 p-4">
              <p className="text-amber-300 text-lg font-medium">Комиссия сайта 10%</p>
              <p className="text-sm text-zinc-400 mt-1">От суммы заказа, который пришёл через платформу.</p>
            </div>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            <span className="text-amber-200 font-medium">Зачем нужна комиссия.</span> На неё сервис живёт и растёт. Она оплачивает хостинг,
            работу администраторов и техподдержку, а каждый ваш взнос увеличивает рекламный бюджет, чтобы на сайт приходило больше клиентов.
          </p>
          <p className="text-sm text-zinc-300 leading-relaxed">
            <span className="text-amber-200 font-medium">Как платится комиссия.</span> После того как клиент оплатил, а вы отметили в кабинете,
            что заказ выполнен, с вами свяжется администратор и согласует перевод удобным способом: наличные, карта, Bizum и т.д.
          </p>
        </section>

        {/* Можно / нельзя */}
        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-emerald-500/25 bg-zinc-950 p-5 md:p-6">
            <SectionTitle>Что можно</SectionTitle>
            <ul className="space-y-3">
              {ALLOWED.map((t) => (
                <li key={t} className="flex gap-3 text-sm text-zinc-300 leading-relaxed">
                  <span className="text-emerald-400 shrink-0">✓</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-red-500/25 bg-zinc-950 p-5 md:p-6">
            <SectionTitle>Чего нельзя</SectionTitle>
            <ul className="space-y-3">
              {FORBIDDEN.map((t) => (
                <li key={t} className="flex gap-3 text-sm text-zinc-300 leading-relaxed">
                  <span className="text-red-400 shrink-0">✕</span>
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Контроль качества */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 md:p-8">
          <SectionTitle>Контроль качества</SectionTitle>
          <p className="text-sm text-zinc-300 leading-relaxed">
            AZUKITA оставляет за собой право проверять статус любой заявки. У нас работает сервис тайных покупателей, и мы держим на контроле
            все заявки, ответы и результат работы. Мы дорожим своей репутацией, и наш приоритет — держать её на высоком уровне.
          </p>
          <p className="text-sm text-zinc-500 leading-relaxed mt-3">
            Администратор может скрыть анкету, отклонить материал или заблокировать аккаунт при нарушении правил.
          </p>
        </section>

        {/* Возможности */}
        <section>
          <SectionTitle>Возможности сервиса</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 hover:border-amber-500/40 transition">
                <h3 className="text-amber-200 font-medium">{f.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed mt-2">{f.text}</p>
                {f.points && (
                  <ul className="mt-3 space-y-2">
                    {f.points.map((p) => (
                      <li key={p} className="flex gap-2 text-sm text-zinc-400 leading-relaxed">
                        <span className="text-amber-500 shrink-0">•</span>
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Клиентам */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 md:p-8">
          <SectionTitle>Для клиентов</SectionTitle>
          <ul className="space-y-3">
            {FOR_CLIENTS.map((t) => (
              <li key={t} className="flex gap-3 text-sm text-zinc-300 leading-relaxed">
                <span className="text-amber-500 shrink-0">•</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Footer />
    </main>
  )
}
