import type { Metadata } from 'next'
import Link from 'next/link'
import InfoPage from '@/components/InfoPage'
import { BUSINESS } from '@/lib/business'
import { LEGAL_PATHS, hreflang } from '@/lib/intl/core'
import { VAT_RATE } from '@/lib/digitalShop'

export const metadata: Metadata = {
  title: 'Доставка и оплата цифровых товаров',
  description: 'Как оплатить и получить цифровые товары AZUKITA Digital: оплата картой через Stripe, мгновенная доставка ссылкой, доставка 0 €.',
  alternates: { canonical: '/info/delivery', languages: hreflang(LEGAL_PATHS.delivery) },
}

export default function DeliveryPage() {
  return (
    <InfoPage
      title="Доставка и оплата"
      updated="10.12.2026"
      intro="Правила для цифровых товаров раздела AZUKITA Digital: программы для Windows, квиз-системы, музыкальные интерактивы и сценарии."
      sections={[
        {
          title: 'Что вы покупаете',
          body: (
            <p>
              Цифровой товар: файлы для скачивания (программа, папка с материалами, инструкция). Физические носители не
              отправляются. На странице каждого товара указано, что входит в комплект и какие нужны системные требования.
            </p>
          ),
        },
        {
          title: 'Цена',
          body: (
            <p>
              Цена на странице товара окончательная, IVA {VAT_RATE}% уже включён. Доставка 0 €. Других платежей и подписок нет.
              На странице оплаты Stripe вы увидите ту же сумму.
            </p>
          ),
        },
        {
          title: 'Оплата',
          body: (
            <p>
              Нажмите «Купить» на странице товара. Откроется защищённая страница оплаты Stripe: банковская карта, Apple Pay
              или Google Pay. Регистрация на сайте не нужна. Мы не видим и не храним данные вашей карты.
            </p>
          ),
        },
        {
          title: 'Доставка',
          body: (
            <>
              <p>
                Сразу после оплаты откроется страница со ссылкой на скачивание. Обычно это занимает несколько секунд. Сохраните
                эту страницу в закладки, ссылка по ней работает и потом.
              </p>
              <p>
                Если вы вошли в аккаунт, покупка также сохранится в разделе «Мои покупки». Если ссылка потерялась или не
                открывается, напишите нам{BUSINESS.email ? <> на {BUSINESS.email}</> : null}, и мы пришлём её на ваш email в
                течение {BUSINESS.replyHours} часов.
              </p>
            </>
          ),
        },
        {
          title: 'Где действует',
          body: <p>Цифровые товары доступны покупателям в Испании и других странах. Доставка всегда электронная и бесплатная.</p>,
        },
        {
          title: 'Возврат',
          body: (
            <p>
              Условия возврата описаны на странице <Link href="/info/refund" className="text-amber-300 underline">«Возврат»</Link>.
            </p>
          ),
        },
      ]}
    />
  )
}
