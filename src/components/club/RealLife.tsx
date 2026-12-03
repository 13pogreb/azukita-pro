// «Клуб в реальной жизни»: крупные карточки 2×2 с цветным свечением, большой иконкой и номером.
// Используется на публичной странице /pro и в кабинете (PRO-клуб).

export type RealLifeItem = { icon: string; title: string; text: string; tag?: string }

export const REAL_LIFE: RealLifeItem[] = [
  {
    icon: '🍷',
    title: 'Встречи клуба',
    tag: 'Офлайн',
    text: 'Встречи в ресторане: знакомства, разговоры о рынке, обмен контактами. Приглашения приходят в Telegram.',
  },
  {
    icon: '📸',
    title: 'В центре внимания',
    tag: 'Instagram · YouTube',
    text: 'Публикации и интервью в Instagram и YouTube AZUKITA, рассылка клиентам, совместные рекламные кампании и бесплатный консультант по продвижению.',
  },
  {
    icon: '🤝',
    title: 'Привилегии у партнёров',
    tag: 'Для участников',
    text: 'Специальные условия на аренду техники, студии, печать и всё, что нужно для работы.',
  },
  {
    icon: '🎓',
    title: 'Мастер-классы',
    tag: 'Онлайн и офлайн',
    text: 'Разборы мероприятий, маркетинг, работа с клиентами и ценообразование.',
  },
]

// Свой цвет свечения у каждой карточки, в тёплой гамме сайта
const GLOWS = [
  'from-rose-500/30 via-amber-500/10',
  'from-fuchsia-500/25 via-amber-500/10',
  'from-amber-400/30 via-yellow-500/10',
  'from-orange-500/30 via-amber-500/10',
]

export default function RealLife({
  title = 'Клуб в реальной жизни',
  subtitle = 'Не только сайт: живые встречи, продвижение и привилегии для участников.',
  items = REAL_LIFE,
}: {
  title?: string
  subtitle?: string
  items?: RealLifeItem[]
}) {
  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-amber-400/30 bg-[radial-gradient(circle_at_15%_0%,#3b2f12_0%,#141210_45%,#0a0a0a_100%)] p-5 md:p-10 space-y-7">
      <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/10 blur-3xl" />
      <div className="relative space-y-2">
        <div className="text-[10px] uppercase tracking-[0.35em] text-amber-300/80">AZUKITA PRO · вне экрана</div>
        <h2 className="text-2xl md:text-3xl font-light tracking-wide text-amber-50">{title}</h2>
        <p className="text-sm text-zinc-400 max-w-2xl">{subtitle}</p>
      </div>

      <div className="relative grid sm:grid-cols-2 gap-4 md:gap-5">
        {items.map((it, i) => (
          <article
            key={it.title}
            className="group relative overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950/70 p-6 md:p-7 min-h-[200px] flex flex-col justify-between gap-6 transition duration-300 hover:-translate-y-1 hover:border-amber-400/60 hover:shadow-2xl hover:shadow-amber-500/15"
          >
            {/* Свечение и большая иконка на фоне */}
            <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${GLOWS[i % GLOWS.length]} to-transparent opacity-70 group-hover:opacity-100 transition`} />
            <div className="pointer-events-none absolute -right-4 -bottom-6 text-[120px] leading-none opacity-[0.12] group-hover:opacity-20 group-hover:scale-110 transition duration-500 select-none">
              {it.icon}
            </div>

            <div className="relative flex items-start justify-between gap-3">
              <div className="w-14 h-14 rounded-2xl bg-zinc-950/80 border border-amber-400/40 flex items-center justify-center text-3xl shadow-lg shadow-amber-500/10">
                {it.icon}
              </div>
              <span className="font-mono text-xs text-amber-300/60">0{i + 1}</span>
            </div>

            <div className="relative space-y-2">
              {it.tag && (
                <span className="inline-block px-2.5 py-0.5 rounded-full border border-amber-400/40 bg-amber-500/10 text-[10px] uppercase tracking-widest text-amber-200">
                  {it.tag}
                </span>
              )}
              <h3 className="text-lg md:text-xl text-zinc-50 font-medium">{it.title}</h3>
              <p className="text-sm text-zinc-300/90 leading-relaxed">{it.text}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
