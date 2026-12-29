import type { Metadata } from 'next'
import InfoPage from '@/components/InfoPage'
import { BUSINESS } from '@/lib/business'
import { LEGAL_PATHS, hreflang } from '@/lib/intl/core'

export const metadata: Metadata = {
  title: 'Политика конфиденциальности',
  description: 'Какие данные собирает AZUKITA PRO, зачем и как ими управлять.',
  alternates: { canonical: '/info/privacy', languages: hreflang(LEGAL_PATHS.privacy) },
}

export default function PrivacyPage() {
  return (
    <InfoPage
      title="Конфиденциальность"
      updated="10.12.2026"
      sections={[
        {
          title: 'Кто отвечает за данные',
          body: (
            <p>
              {BUSINESS.legalName || 'Владелец сайта'}
              {BUSINESS.taxId ? <>, NIF {BUSINESS.taxId}</> : null}
              {BUSINESS.address ? <>, {BUSINESS.address}</> : null}
              {BUSINESS.email ? <>. Email: {BUSINESS.email}</> : null}.
            </p>
          ),
        },
        {
          title: 'Какие данные мы получаем',
          body: (
            <ul className="list-disc pl-5 space-y-1">
              <li>При регистрации: имя, email, телефон и данные анкеты, которые вы вводите сами.</li>
              <li>При покупке: email и страну плательщика от Stripe. Данные карты обрабатывает только Stripe, мы их не видим.</li>
              <li>Статистика посещений (Google Analytics) по cookie, только если вы нажали «Принять» на плашке о cookie. Передумали — очистите данные сайта в браузере, и плашка появится снова.</li>
            </ul>
          ),
        },
        {
          title: 'Зачем',
          body: (
            <p>
              Чтобы выполнить заказ и выдать ссылку на скачивание, вести учёт продаж и налогов, отвечать на ваши вопросы и
              улучшать сайт. Данные о покупках хранятся столько, сколько требует налоговое законодательство Испании.
            </p>
          ),
        },
        {
          title: 'Кому передаём',
          body: (
            <p>
              Stripe (оплата), Supabase (хранение данных сайта, ЕС), Vercel (хостинг), Google (статистика). Мы не продаём ваши
              данные.
            </p>
          ),
        },
        {
          title: 'Ваши права',
          body: (
            <p>
              Вы можете запросить копию своих данных, исправление или удаление, а также отозвать согласие. Напишите нам
              {BUSINESS.email ? <> на {BUSINESS.email}</> : null}. Вы также вправе подать жалобу в Agencia Española de Protección de
              Datos (aepd.es).
            </p>
          ),
        },
      ]}
    />
  )
}
