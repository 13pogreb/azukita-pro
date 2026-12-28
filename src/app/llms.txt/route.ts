import { ALL_CATEGORY_SEO } from '@/lib/categories'
import { EVENT_CATEGORIES, EVENT_CITIES } from '@/lib/events'
import { SITE_NAME, SITE_URL } from '@/lib/site'
import { AGENCY_PATH, AGENCY_PATH_EN, AGENCY_PATH_ES } from '@/lib/agency'

export async function GET() {
  const categoryLines = ALL_CATEGORY_SEO.map(
    (c) => `- [${c.plural} в Испании](${SITE_URL}/specialists/${c.slug}): ${c.description}`
  ).join('\n')

  const eventCities = EVENT_CITIES.map((c) => c.ru).join(', ')
  const eventCatLines = EVENT_CATEGORIES.slice(0, 10)
    .map((c) => `- [${c.label} в Испании](${SITE_URL}/events?category=${c.value})`)
    .join('\n')

  const body = `# ${SITE_NAME}

> Ивент-агентство AZUKITA и кураторская витрина проверенных специалистов на Коста-Бланке (Аликанте, Торревьеха, Бенидорм, Алтея, Эльче, Ориуэла) и в Валенсии, Испания. Организация свадеб, дней рождения, юбилеев и корпоративов под ключ. Также онлайн-обучение и сценарии для ведущих по всему миру.

${SITE_NAME} предлагает два формата: организацию мероприятий под ключ командой агентства AZUKITA (концепция, смета, площадка, команда и координация) и самостоятельный подбор исполнителей. В витрине собраны специалисты, которых мы отобрали сами; каждую анкету проверяем вручную.

## Основные разделы

- [Организация праздников под ключ на Коста-Бланке](${SITE_URL}${AGENCY_PATH}): агентство AZUKITA берёт на себя организацию свадьбы, дня рождения, юбилея или корпоратива в Аликанте, Торревьехе, Бенидорме, Алтее и Валенсии: концепция, смета, площадка, команда и координация.
- [Event planning on the Costa Blanca (English)](${SITE_URL}${AGENCY_PATH_EN}): the same full-service agency page in English, for international clients. English home and catalogue: ${SITE_URL}/en
- [Organización de eventos en Alicante y la Costa Blanca (español)](${SITE_URL}${AGENCY_PATH_ES}): la agencia en español. Inicio y catálogo de profesionales: ${SITE_URL}/es
- [Свадьбы на Коста-Бланке — AZUKITA Wedding](${SITE_URL}/wedding): свадебное агентство, свадьбы у моря и на виллах; версии на [испанском](${SITE_URL}/wedding/es), [английском](${SITE_URL}/wedding/en) и [украинском](${SITE_URL}/wedding/ua).
- [Витрина специалистов Коста-Бланки и Испании](${SITE_URL}/#catalog): ведущие, DJ, фотографы, видеографы, декораторы, артисты, координаторы и площадки, которых мы отобрали сами.
- [Афиша «Давай сходим?»](${SITE_URL}/events): концерты, фестивали, вечеринки, театр, stand-up, выставки, ярмарки и детские события в Торревьехе, Аликанте, Бенидорме, Валенсии и других городах (${eventCities}).
- [Быстрый тендер](${SITE_URL}/tenders): заказчик указывает дату, город и бюджет, свободные специалисты присылают предложения без демпинга.
- [Бесплатный планер праздника](${SITE_URL}/planner): поэтапный чек-лист подготовки, планирование бюджета и сбор команды специалистов для свадьбы, дня рождения или корпоратива.
- [Академия AZUKITA](${SITE_URL}/courses): курсы для ведущих, DJ, аниматоров и тех, кто хочет в ивент (онлайн по всему миру и офлайн в Испании). Лучших выпускников берём в команду.
- [AZUKITA Digital](${SITE_URL}/digital): цифровые товары AZUKITA: программы для ведущих (караоке, квиз-система, медиапульт для Windows) и музыкальные интерактивы. Оплата картой через Stripe, мгновенное скачивание.
- [Закрытый клуб AZUKITA PRO](${SITE_URL}/pro): сообщество отобранных лидеров event-индустрии Испании.
- [Правила и возможности](${SITE_URL}/rules): условия для клиентов и специалистов, защита сделок, сервисный сбор, кэшбэк баллами и электронные соглашения.

## Категории специалистов в Испании

${categoryLines}

## Популярные разделы афиши в Испании

${eventCatLines}

## География и контакты

- Основной регион агентства: Коста-Бланка (провинция Аликанте) и Валенсия, Испания. По договорённости — другие города Испании.
- Онлайн-курсы и цифровые сценарии — по всему миру.
- Поддержка (WhatsApp / телефон): +34 641 55 12 45
- Подробная версия с актуальными анкетами, событиями и курсами: ${SITE_URL}/llms-full.txt
`

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
