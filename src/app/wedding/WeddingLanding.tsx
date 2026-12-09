'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FAN_HTML, LOCATIONS_HTML } from './blocks'
import { initFan, initLocations } from './effects'

const A = '/wedding-assets'
const WHATSAPP_URL =
  'https://wa.me/34641551245?text=' +
  encodeURIComponent('Здравствуйте! Хочу узнать про организацию свадьбы в Испании (AZUKITA Wedding).')

const NAV = [
  { label: 'О нас', href: '#wedding-services' },
  { label: 'Свадебные площадки', href: '#wedding-locations' },
  { label: 'Советы по организации', href: '#wedding-faq' },
]

const SERVICES = [
  {
    img: 'img_2518.jpg',
    title: 'Подбор площадки',
    text: ['Найдём то самое место, где вы сразу', 'почувствуете: «Это наше».', 'Услышим ваши мечты', 'и бережно впишем их в бюджет'],
  },
  {
    img: 'img_2522.jpg',
    title: 'Координация свадебного дня',
    text: ['В день свадьбы вы просто счастливы,', 'а всё остальное мы берём на себя.', 'Следим, чтобы каждый подрядчик и каждая', 'минута были на своём месте'],
  },
  {
    img: 'img_2519.jpg',
    title: 'Музыка и Ведущий',
    text: ['Подберём музыку и программу, которые согреют гостей и подарят вашему празднику свой особенный ритм.', 'С душой, а не по шаблону.'],
  },
  {
    img: 'img_2520.jpg',
    title: 'Декор и оформление',
    text: ['Превратим вашу историю в атмосферу:', 'цветы, свет и детали,', 'которые расскажут о вас без слов', 'и останутся в памяти гостей.'],
  },
  {
    img: 'img_2521.jpg',
    title: 'Фото и видео',
    text: ['Соберём команду, которая поймает настоящее: слёзы счастья, смех, взгляды.', 'Чтобы вы могли вернуться', 'в этот день снова и снова.'],
  },
  {
    img: 'img_2523.jpg',
    title: 'Организация мероприятий',
    text: ['Продумаем и соединим все детали торжества, чтобы вы ни о чём не тревожились и проживали каждый момент с открытым сердцем.', 'Стоимость услуги организации 10% от бюджета'],
  },
]

const WHY = [
  {
    title: 'Знаем испанские свадьбы изнутри',
    text: ['Объясним заранее, как проходит банкет в Испании, что с алкоголем и едой на открытой площадке и что можно привезти своё.', 'Никаких сюрпризов в день свадьбы.'],
  },
  {
    title: 'Площадки под ваш запрос',
    text: ['Горная вилла, финка, ресторан у моря и другие места.', 'Подберём то, что подходит по числу гостей и бюджету, а на ряде площадок можно со своим кейтерингом.'],
  },
  {
    title: 'Профессиональное сопровождение',
    text: ['Мы будем рядом на каждом этапе организации свадьбы, от выбора подрядчиков до координации свадебного дня.'],
  },
]

const GALLERY = [
  'img_6449_2.jpg',
  'img_0964.jpg',
  'img_8263.jpg',
  'dsc09174_1.jpg',
  'img_0950.jpg',
  'img_0959.jpg',
  'dsc07918.jpg',
  'dsc08566_1.jpg',
  'img_8261.jpg',
  'img_0961.jpg',
  'img_1169.jpg',
  'img_0278.jpg',
]

const FAQ = [
  {
    q: 'Можно ли организовать свадьбу в Испании удалённо?',
    a: ['Да. Многие пары выбирают площадку и подрядчиков онлайн, а организатор на месте проверяет всё лично и ведёт подготовку.'],
  },
  {
    q: 'За сколько времени нужно начинать подготовку?',
    a: ['Обычно за 6-12 месяцев, особенно если свадьба в высокий сезон. Для камерного формата иногда хватает 3-4 месяцев.', 'Нам удавалось организовать всё и за 1 месяц в срочном порядке.'],
  },
  {
    q: 'Можно ли привезти свой кейтеринг?',
    a: ['На некоторых площадках да, например на нашей финке. Но далеко не везде: многие площадки работают только со своим кейтерингом и больше никого не пускают. Условия зависят от конкретного места.'],
  },
]

function Lines({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((l, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {l}
        </span>
      ))}
    </>
  )
}

function TelegramIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M50 100c27.614 0 50-22.386 50-50S77.614 0 50 0 0 22.386 0 50s22.386 50 50 50Zm21.977-68.056c.386-4.38-4.24-2.576-4.24-2.576-3.415 1.414-6.937 2.85-10.497 4.302-11.04 4.503-22.444 9.155-32.159 13.734-5.268 1.932-2.184 3.864-2.184 3.864l8.351 2.577c3.855 1.16 5.91-.129 5.91-.129l17.988-12.238c6.424-4.38 4.882-.773 3.34.773l-13.49 12.882c-2.056 1.804-1.028 3.35-.129 4.123 2.55 2.249 8.82 6.364 11.557 8.16.712.467 1.185.778 1.292.858.642.515 4.111 2.834 6.424 2.319 2.313-.516 2.57-3.479 2.57-3.479l3.083-20.226c.462-3.511.993-6.886 1.417-9.582.4-2.546.705-4.485.767-5.362Z"
        fill="#ffffff"
      />
    </svg>
  )
}

function InstagramIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M50 100C77.6142 100 100 77.6142 100 50C100 22.3858 77.6142 0 50 0C22.3858 0 0 22.3858 0 50C0 77.6142 22.3858 100 50 100ZM25 39.3918C25 31.4558 31.4566 25 39.3918 25H60.6082C68.5442 25 75 31.4566 75 39.3918V60.8028C75 68.738 68.5442 75.1946 60.6082 75.1946H39.3918C31.4558 75.1946 25 68.738 25 60.8028V39.3918ZM36.9883 50.0054C36.9883 42.8847 42.8438 37.0922 50.0397 37.0922C57.2356 37.0922 63.0911 42.8847 63.0911 50.0054C63.0911 57.1252 57.2356 62.9177 50.0397 62.9177C42.8438 62.9177 36.9883 57.1252 36.9883 50.0054ZM41.7422 50.0054C41.7422 54.5033 45.4641 58.1638 50.0397 58.1638C54.6153 58.1638 58.3372 54.5041 58.3372 50.0054C58.3372 45.5066 54.6145 41.8469 50.0397 41.8469C45.4649 41.8469 41.7422 45.5066 41.7422 50.0054ZM63.3248 39.6355C64.9814 39.6355 66.3244 38.2925 66.3244 36.6359C66.3244 34.9793 64.9814 33.6363 63.3248 33.6363C61.6682 33.6363 60.3252 34.9793 60.3252 36.6359C60.3252 38.2925 61.6682 39.6355 63.3248 39.6355Z"
        fill="#ffffff"
      />
    </svg>
  )
}

function Header() {
  const [open, setOpen] = useState(false)
  const socials = (
    <div className="flex items-center gap-3">
      <a href="https://t.me/azukita_wedding" target="_blank" rel="nofollow noopener" aria-label="Telegram" className="hover:opacity-80 transition">
        <TelegramIcon />
      </a>
      <a href="https://www.instagram.com/azukita.wedding/" target="_blank" rel="nofollow noopener" aria-label="Instagram" className="hover:opacity-80 transition">
        <InstagramIcon />
      </a>
    </div>
  )
  const back = (
    <Link
      href="/"
      className="inline-flex items-center gap-1.5 rounded-full border border-white/40 px-4 py-1.5 text-[11px] uppercase tracking-[0.22em] text-white hover:bg-white hover:text-black transition"
    >
      <span aria-hidden="true">←</span> AZUKITA PRO
    </Link>
  )
  return (
    <>
      {/* Компьютер: прозрачная шапка поверх видео, как в оригинале */}
      <header className="hidden min-[961px]:block absolute top-0 inset-x-0 z-30">
        <div className="mx-auto max-w-[1200px] px-5 h-[70px] flex items-center justify-between">
          <nav className="flex items-center gap-8">
            {NAV.map((l) => (
              <a key={l.href} href={l.href} className="text-white text-base font-semibold hover:opacity-70 transition">
                {l.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-6">
            {socials}
            {back}
          </div>
        </div>
      </header>

      {/* Телефон: чёрная полоса «Меню» с бургером */}
      <header className="min-[961px]:hidden fixed top-0 inset-x-0 z-40 bg-[#111]">
        <div className="h-16 px-5 flex items-center justify-between">
          <span className="text-white text-lg font-semibold">Меню</span>
          <button
            type="button"
            aria-expanded={open}
            aria-label="Навигационное меню"
            onClick={() => setOpen((v) => !v)}
            className="w-7 h-5 relative"
          >
            <span className={`absolute left-0 h-0.5 w-7 bg-white transition-all ${open ? 'top-2 rotate-45' : 'top-0'}`} />
            <span className={`absolute left-0 top-2 h-0.5 w-7 bg-white transition-opacity ${open ? 'opacity-0' : ''}`} />
            <span className={`absolute left-0 h-0.5 w-7 bg-white transition-all ${open ? 'top-2 -rotate-45' : 'top-4'}`} />
          </button>
        </div>
        {open && (
          <div className="bg-black px-5 pb-8 pt-4 flex flex-col items-center gap-6 text-center">
            {NAV.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="text-white text-lg font-semibold">
                {l.label}
              </a>
            ))}
            {socials}
            {back}
          </div>
        )}
      </header>
    </>
  )
}

function Hero() {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (v && window.matchMedia('(prefers-reduced-motion: reduce)').matches) v.pause()
  }, [])
  return (
    <section className="relative h-[100svh] min-h-[560px] w-full overflow-hidden flex items-center justify-center">
      <video
        ref={ref}
        className="absolute inset-0 w-full h-full object-cover"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster={`${A}/img_0961.jpg`}
        aria-hidden="true"
      >
        <source src={`${A}/hero.mp4`} type="video/mp4" />
      </video>
      <div
        className="absolute inset-0"
        style={{ backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.40), rgba(0,0,0,0.80))' }}
        aria-hidden="true"
      />
      <div className="relative z-10 px-5 max-w-[1000px] text-center text-white">
        <h1 className="text-[36px] font-light tracking-[0.04em] leading-[1.17] mb-5 md:mb-[60px]">AZUKITA WEDDING</h1>
        <p className="text-[18px] leading-[1.45] md:text-[22px] md:leading-[1.55] mb-10 md:mb-20">
          ВАША СВАДЬБА В ИСПАНИИ
          <br />
          Площадка, подрядчики, декор и программа. Всё берём на себя.
          <br />
          <br />
          <br />7 лет в ивент-сфере и внимание к каждой паре
        </p>
        <a
          href="#wedding-form"
          className="inline-flex items-center justify-center h-[60px] px-[30px] md:px-[60px] rounded-full bg-[#333333] text-[#f0c89b] text-base font-bold uppercase transition hover:bg-[#3d3d3d]"
        >
          Получить расчет свадьбы
        </a>
      </div>
    </section>
  )
}

function Services() {
  return (
    <section id="wedding-services" className="bg-[#dfd8ce] pt-[90px] md:pt-[150px] pb-[30px] text-black scroll-mt-16">
      <div className="mx-auto max-w-[1200px] px-5 text-center">
        <h2 className="text-[30px] md:text-[42px] leading-[1.23] font-semibold mb-5 min-[961px]:mb-10">
          Услуги свадебного агентства
        </h2>
        <p className="mx-auto max-w-[560px] text-[20px] leading-[1.4] md:text-[24px] md:leading-[1.5] mb-[45px] min-[961px]:mb-[90px]">
          Создадим вашу свадьбу в Испании <br />
          от первого «давайте начнём» <br />
          до последнего танца: найдём место, соберём команду, <br />
          продумаем каждую деталь.
        </p>
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-x-10 gap-y-[45px] md:gap-y-[90px] pb-[45px]">
          {SERVICES.map((s) => (
            <li key={s.title} className="flex flex-col items-center">
              <div
                className="w-[100px] h-[100px] rounded-full bg-cover bg-center mb-[25px]"
                style={{ backgroundImage: `url(${A}/${s.img})` }}
                role="img"
                aria-label={s.title}
              />
              <h3 className="text-[18px] sm:text-[20px] leading-[1.17] font-semibold mb-3">{s.title}</h3>
              <p className="text-[15px] sm:text-[16px] leading-[1.55]">
                <Lines lines={s.text} />
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Founder() {
  const text = (
    <>
      <h2 className="text-[26px] md:text-[30px] min-[900px]:text-[40px] leading-[1.17] font-semibold mb-1">Анна Вербицкая</h2>
      <p className="text-[15px] leading-[1.55] mb-[18px]">
        Организатор руководитель команды
        <br />и основатель агентства Azukita Wedding
      </p>
      <p className="text-[16px] md:text-[18px] leading-[1.55]">
        Организатор свадеб — человек, который позаботится о всех вопросах организации, проконтролирует время и сделает все
        необходимые звонки. Наш профессионал будет на связи 24 часа в сутки и будет отвечать на все возникающие вопросы.
      </p>
    </>
  )
  return (
    <section className="text-white">
      <div
        className="relative h-[240px] min-[481px]:h-[360px] min-[641px]:h-[500px] min-[961px]:h-[700px] bg-cover"
        style={{ backgroundImage: `url(${A}/img_0971.jpg)`, backgroundPosition: '57% 33%' }}
        role="img"
        aria-label="Анна Вербицкая, основатель Azukita Wedding"
      >
        <div className="absolute inset-0 bg-black/30" aria-hidden="true" />
        <div className="hidden min-[961px]:flex relative h-full mx-auto max-w-[1200px] px-5 items-center">
          <div className="w-[460px] py-[42px]">{text}</div>
        </div>
      </div>
      <div className="min-[961px]:hidden bg-[#141414] px-5 pt-[45px] pb-[60px]">{text}</div>
    </section>
  )
}

function Locations() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current?.querySelector<HTMLElement>('.vb-locations')
    return root ? initLocations(root) : undefined
  }, [])
  return <div id="wedding-locations" ref={ref} className="scroll-mt-16" dangerouslySetInnerHTML={{ __html: LOCATIONS_HTML }} />
}

function Why() {
  return (
    <section className="bg-[#efefef] py-[60px] md:py-[90px] text-black">
      <div className="mx-auto max-w-[1200px] px-5">
        <h2 className="text-center text-[30px] md:text-[42px] leading-[1.23] font-normal mb-[45px] min-[961px]:mb-[105px]">
          ПОЧЕМУ ВЫБИРАЮТ НАС
        </h2>
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-10">
          {WHY.map((w) => (
            <li key={w.title}>
              <h3 className="text-[16px] sm:text-[18px] lg:text-[20px] leading-[1.35] font-normal">{w.title}</h3>
              <p className="mt-5 text-[14px] lg:text-[16px] leading-[1.55]">
                <Lines lines={w.text} />
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Arrow({ dir, onClick }: { dir: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 'left' ? 'Предыдущий слайд' : 'Следующий слайд'}
      className="w-10 h-10 shrink-0 rounded-full bg-[#e8e8e8] flex items-center justify-center hover:bg-white transition"
    >
      <svg width="9" height="17" viewBox="0 0 7.3 13" aria-hidden="true" className={dir === 'right' ? 'rotate-180' : ''}>
        <polyline fill="none" stroke="#000" strokeWidth="1" points="7.3,0.3 0.7,6.5 7.3,12.7" />
      </svg>
    </button>
  )
}

function Gallery() {
  const [idx, setIdx] = useState(0)
  const total = GALLERY.length
  const go = (i: number) => setIdx((i + total) % total)
  const touch = useRef<number | null>(null)
  return (
    <section className="bg-[#333333] pt-[75px]" aria-roledescription="carousel" aria-label="Фотографии наших свадеб">
      <div className="mx-auto max-w-[1100px] px-5 flex items-center gap-3 md:gap-8">
        <div className="hidden md:block">
          <Arrow dir="left" onClick={() => go(idx - 1)} />
        </div>
        <div
          className="relative flex-1 overflow-hidden"
          onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
          onTouchEnd={(e) => {
            const start = touch.current
            const end = e.changedTouches[0]?.clientX
            touch.current = null
            if (start == null || end == null || Math.abs(end - start) < 40) return
            go(end < start ? idx + 1 : idx - 1)
          }}
        >
          <div className="wd-gallery__track flex" style={{ transform: `translateX(-${idx * 100}%)` }}>
            {GALLERY.map((g, i) => (
              <div
                key={g}
                className="w-full shrink-0 bg-cover bg-center"
                style={{ backgroundImage: `url(${A}/${g})`, paddingBottom: '63.9535%' }}
                role="img"
                aria-label={`Фото ${i + 1} из ${total}`}
                aria-hidden={i !== idx}
              />
            ))}
          </div>
        </div>
        <div className="hidden md:block">
          <Arrow dir="right" onClick={() => go(idx + 1)} />
        </div>
      </div>
      <div className="flex items-center justify-center gap-4 pt-6 md:hidden">
        <Arrow dir="left" onClick={() => go(idx - 1)} />
        <Arrow dir="right" onClick={() => go(idx + 1)} />
      </div>
      <div className="flex justify-center gap-2.5 pt-6" role="tablist" aria-label="Слайды">
        {GALLERY.map((g, i) => (
          <button
            key={g}
            type="button"
            aria-label={`Слайд ${i + 1}`}
            aria-selected={i === idx}
            role="tab"
            onClick={() => go(i)}
            className={`w-2 h-2 rounded-full transition ${i === idx ? 'bg-white' : 'bg-[#c7c7c7]/60 hover:bg-white/80'}`}
          />
        ))}
      </div>
    </section>
  )
}

function RequestForm() {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle')
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (status === 'sending') return
    if (name.trim().length < 2 || phone.replace(/\D/g, '').length < 6) {
      setStatus('error')
      setError('Укажите имя и телефон.')
      return
    }
    setStatus('sending')
    setError('')
    try {
      const res = await fetch('/api/turnkey-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: 'Свадьба (AZUKITA Wedding)',
          city: 'Испания, Коста Бланка',
          client_name: name.trim(),
          contact: phone.trim(),
          website,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Не удалось отправить заявку.')
      setStatus('ok')
      setName('')
      setPhone('')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Не удалось отправить заявку.')
    }
  }

  return (
    <section id="wedding-form" className="bg-[#333333] pt-[60px] pb-[75px] text-white scroll-mt-16">
      <div className="mx-auto max-w-[960px] px-5 text-center">
        <h2 className="text-[20px] leading-[1.23] font-semibold mb-[32px] min-[961px]:mb-[74px]">Оставьте заявку на консультацию</h2>
        {status === 'ok' ? (
          <p className="text-[18px] leading-[1.55] max-w-[560px] mx-auto">
            Спасибо! Заявка отправлена, Анна свяжется с вами в ближайшее время.
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-col md:flex-row gap-4 md:gap-5 items-stretch" noValidate>
            <input
              type="text"
              autoComplete="name"
              placeholder="Ваше имя"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Ваше имя"
              required
              className="flex-1 h-[60px] rounded-full bg-white text-black px-6 text-base outline-none placeholder:text-black/50 focus:ring-2 focus:ring-[#f0c89b]"
            />
            <input
              type="tel"
              autoComplete="tel"
              placeholder="Ваш телефон"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-label="Ваш телефон"
              required
              className="flex-1 h-[60px] rounded-full bg-white text-black px-6 text-base outline-none placeholder:text-black/50 focus:ring-2 focus:ring-[#f0c89b]"
            />
            <div aria-hidden="true" className="absolute -left-[5000px] w-px h-px overflow-hidden">
              <label htmlFor="wedding-website">Ваш сайт</label>
              <input id="wedding-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
            <button
              type="submit"
              disabled={status === 'sending'}
              className="h-[60px] px-[45px] rounded-[30px] bg-[#6d6d6d] text-white text-base font-bold transition hover:bg-[#7a7a7a] disabled:opacity-60"
            >
              {status === 'sending' ? 'Отправляем…' : 'Отправить'}
            </button>
          </form>
        )}
        {status === 'error' && error && (
          <p role="alert" className="mt-4 text-[15px] text-[#f0c89b]">
            {error}
          </p>
        )}
        <a
          href={WHATSAPP_URL}
          target="_blank"
          rel="noopener"
          className="mt-6 inline-flex items-center justify-center gap-2 h-[52px] px-8 rounded-full border border-[#f0c89b]/70 text-[#f0c89b] text-sm uppercase tracking-[0.12em] hover:bg-[#f0c89b] hover:text-[#333333] transition"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.32l-.34-.2-3.57.94.95-3.48-.22-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.2 4.24-9.44 9.45-9.44a9.38 9.38 0 0 1 6.68 2.77 9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44m8.04-17.49A11.3 11.3 0 0 0 12.05.67C5.78.67.68 5.77.68 12.04c0 2 .52 3.96 1.52 5.68L.58 23.6l6.02-1.58a11.35 11.35 0 0 0 5.44 1.39h.01c6.27 0 11.37-5.1 11.37-11.37 0-3.04-1.18-5.89-3.33-8.04" />
          </svg>
          Написать в WhatsApp
        </a>
        <p className="mt-[30px] text-[12px] sm:text-[14px] min-[1201px]:text-[15px] leading-[1.55]">
          Нажимая на кнопку, вы даете согласие на обработку персональных данных и соглашаетесь c политикой конфиденциальности
        </p>
      </div>
    </section>
  )
}

function Faq() {
  return (
    <section id="wedding-faq" className="bg-[#efefef] pt-[60px] pb-[60px] text-black scroll-mt-16">
      <div className="mx-auto max-w-[800px] px-5">
        <h2 className="text-center text-[30px] md:text-[42px] leading-[1.23] font-semibold mb-[45px]">Частые вопросы</h2>
        <div className="flex flex-col gap-[50px] md:gap-[30px]">
          {FAQ.map((f) => (
            <div key={f.q} itemScope itemType="https://schema.org/Question">
              <div className="wd-faq__bubble bg-[#222222] text-white mb-5 md:mb-[30px]">
                <div className="md:table-cell md:w-[100px] md:pr-[15px] md:pt-[3px] mb-1 md:mb-0 text-[10px] md:text-[12px] uppercase tracking-[0.04em] font-semibold">
                  Вопрос:
                </div>
                <div className="md:table-cell text-[14px] md:text-[16px] leading-[1.55] font-bold" itemProp="name">
                  {f.q}
                </div>
                <div className="wd-faq__tail wd-faq__tail--left" aria-hidden="true">
                  <svg width="33" height="24" viewBox="0 0 33 24">
                    <g transform="translate(-1244 -3123)" fill="#222">
                      <path d="M1255,3123c0,0-0.7,5.7-2,8.8c-1.9,4.3-7.7,13.4-7.7,13.4s9.3-2.5,18-8.8c2.6-1.9,10.4-11,12.6-13.5" />
                    </g>
                  </svg>
                </div>
              </div>
              <div className="wd-faq__bubble bg-[#eeeeee]" itemProp="acceptedAnswer" itemScope itemType="https://schema.org/Answer">
                <div className="md:table-cell md:w-[100px] md:pr-[15px] md:pt-[3px] mb-1 md:mb-0 text-[10px] md:text-[12px] uppercase tracking-[0.04em] font-semibold">
                  Ответ:
                </div>
                <div className="md:table-cell text-[14px] md:text-[16px] leading-[1.55]" itemProp="text">
                  <Lines lines={f.a} />
                </div>
                <div className="wd-faq__tail wd-faq__tail--right" aria-hidden="true">
                  <svg width="33" height="24" viewBox="0 0 33 24">
                    <g transform="translate(-1244 -3123)" fill="#eee">
                      <path
                        d="M1275.13811,3123 C1272.95728,3125.43852 1265.08297,3134.61485 1262.52627,3136.47672 C1253.84354,3142.79977 1244.5,3145.28571 1244.5,3145.28571 C1244.5,3145.28571 1250.29058,3136.12799 1252.15133,3131.84682 C1253.51931,3128.69942 1254.18621,3123 1254.18621,3123"
                        transform="translate(1259.819055, 3134.142857) scale(-1, 1) translate(-1259.819055, -3134.142857)"
                      />
                    </g>
                  </svg>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Fan() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current?.querySelector<HTMLElement>('.xk7-hero')
    return root ? initFan(root) : undefined
  }, [])
  return <div ref={ref} dangerouslySetInnerHTML={{ __html: FAN_HTML }} />
}

function Footer() {
  return (
    <footer className="bg-[#0d0d0d] py-[60px] text-center text-[#d7d7d7]">
      <div className="mx-auto max-w-[800px] px-5">
        <p className="text-[16px] md:text-[20px] leading-[1.55]">2026</p>
        <p className="mt-10 text-[14px] text-[#9d9d9d]">
          Все фотографии, тексты и видеоматериалы принадлежат их владельцам и использованы для демонстрации.
        </p>
        <p className="mt-6 text-[12px] uppercase tracking-[0.32em] text-[#9d9d9d]">
          <Link href="/" className="hover:text-[#c9a875] transition">
            AZUKITA PRO
          </Link>
        </p>
      </div>
    </footer>
  )
}

export default function WeddingLanding({ fontClass }: { fontClass: string }) {
  return (
    <div className={`wd-root ${fontClass} pt-16 min-[961px]:pt-0`}>
      <Header />
      <Hero />
      <Services />
      <Founder />
      <Locations />
      <Why />
      <Gallery />
      <RequestForm />
      <Faq />
      <Fan />
      <Footer />
    </div>
  )
}
