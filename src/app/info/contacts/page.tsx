import type { Metadata } from 'next'
import InfoPage from '@/components/InfoPage'
import { BUSINESS } from '@/lib/business'
import { LEGAL_PATHS, hreflang } from '@/lib/intl/core'

export const metadata: Metadata = {
  title: 'Правовая информация (Aviso legal)',
  description: 'Владелец сайта AZUKITA PRO, реквизиты продавца AZUKITA Digital, контакты и правила использования сайта.',
  alternates: { canonical: '/info/contacts', languages: hreflang(LEGAL_PATHS.contacts) },
}

function Row({ label, value, href }: { label: string; value: string; href?: string }) {
  if (!value) return null
  return (
    <div className="flex flex-col sm:flex-row sm:gap-4 py-2 border-b border-zinc-900">
      <dt className="sm:w-56 text-zinc-500">{label}</dt>
      <dd className="text-zinc-200">{href ? <a href={href} className="text-amber-300 hover:underline">{value}</a> : value}</dd>
    </div>
  )
}

export default function ContactsPage() {
  const tel = BUSINESS.phone.replace(/[^+0-9]/g, '')
  return (
    <InfoPage
      title="Правовая информация (Aviso legal)"
      updated="10.12.2026"
      intro="По закону Испании о сервисах информационного общества (Ley 34/2002, LSSI-CE, ст. 10) владелец сайта сообщает о себе следующие данные. Этот же человек продаёт цифровые товары AZUKITA Digital: принимает оплату, выдаёт чеки и отвечает за возвраты."
      sections={[
        {
          title: 'Владелец сайта и продавец',
          body: (
            <dl>
              <Row label="Продавец" value={BUSINESS.legalName} />
              <Row label="Торговое название" value={BUSINESS.tradeName} />
              <Row label="NIF" value={BUSINESS.taxId} />
              <Row label="Адрес" value={BUSINESS.address} />
              <Row label="Email" value={BUSINESS.email} href={BUSINESS.email ? `mailto:${BUSINESS.email}` : undefined} />
              <Row label="Телефон и WhatsApp" value={BUSINESS.phone} href={tel ? `tel:${tel}` : undefined} />
            </dl>
          ),
        },
        {
          title: 'Как с нами связаться',
          body: (
            <p>
              Пишите на email или в WhatsApp. Отвечаем в течение {BUSINESS.replyHours} часов в рабочие дни. По вопросам заказа
              укажите название товара и email, с которого платили.
            </p>
          ),
        },
        {
          title: 'Что делает сайт',
          body: (
            <p>
              AZUKITA PRO помогает организовать праздники на Коста-Бланке: агентство, каталог независимых специалистов, афиша,
              обучение и магазин цифровых товаров AZUKITA Digital. Специалисты в каталоге работают самостоятельно и сами
              отвечают за свои услуги, договор на услугу заключается напрямую с ними. Подробно об этом в{' '}
              <a href="/rules" className="text-amber-300 hover:underline">правилах сервиса</a>.
            </p>
          ),
        },
        {
          title: 'Интеллектуальная собственность',
          body: (
            <p>
              Тексты, дизайн, логотип AZUKITA PRO и цифровые товары принадлежат владельцу сайта или используются с разрешения
              авторов. Копировать и распространять их без письменного согласия нельзя. Фото и описания в анкетах специалистов
              публикуют сами специалисты и отвечают за них.
            </p>
          ),
        },
        {
          title: 'Жалобы',
          body: (
            <p>
              Если что-то пошло не так, сначала напишите нам на {BUSINESS.email || 'email'}: обычно всё решается за один-два дня.
              По запросу мы выдаём официальный бланк жалобы (hoja de reclamaciones). Также вы можете обратиться в службу защиты
              прав потребителей по месту жительства.
            </p>
          ),
        },
        {
          title: 'Применимое право',
          body: (
            <p>
              К работе сайта и к покупкам применяется право Испании. Если вы покупатель-потребитель, споры рассматриваются в суде
              по вашему месту жительства, и вы сохраняете все права, которые даёт закон вашей страны.
            </p>
          ),
        },
      ]}
    />
  )
}
