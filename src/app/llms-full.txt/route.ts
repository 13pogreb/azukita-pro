import { digitalPrice } from '@/lib/digitalShop'
import { ALL_CATEGORY_SEO, parseCategories } from '@/lib/categories'
import { EVENT_CITIES, formatEventPrice, formatEventWhen, localDate } from '@/lib/events'
import { getPublicEvents } from '@/lib/server/events/publicEvents'
import { getPublicPkCatalog, getPublicSpecialists } from '@/lib/server/publicData'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'
import { AGENCY_PATH } from '@/lib/agency'

export async function GET() {
  const [specialists, eventsPage, courses, konkursy] = await Promise.all([
    getPublicSpecialists(),
    getPublicEvents(
      { q: '', city: '', province: '', category: '', when: 'all', from: '', to: '', price: '', page: 1 },
      localDate(new Date())
    ),
    getPublicPkCatalog('course'),
    getPublicPkCatalog('konkurs'),
  ])

  const specsSection = (specialists || [])
    .slice(0, 60)
    .map((s) => {
      const cats = parseCategories(s.category).join(', ') || 'Специалист'
      const geo = [s.work_country || 'España', s.work_province, ...(s.work_cities || []), s.nationwide ? 'выезд по всей Испании' : null]
        .filter(Boolean)
        .join(', ')
      const desc = truncate(s.description, 180)
      return `- [${s.full_name}](${SITE_URL}/specialist/${s.id}) — ${cats} | ${s.price || 'Цена по запросу'} | ${geo}${desc ? ` — ${desc}` : ''}`
    })
    .join('\n')

  const eventsSection = (eventsPage.events || [])
    .slice(0, 24)
    .map((e) => `- [${e.title}](${SITE_URL}/events/${e.slug}) — ${formatEventWhen(e)} | ${e.city || 'Испания'} | ${formatEventPrice(e)}`)
    .join('\n')

  const coursesSection = (courses?.products || [])
    .slice(0, 20)
    .map((c) => `- [${c.title}](${SITE_URL}/courses/${c.id}) — ${c.category} (${c.format}${c.city ? `, ${c.city}` : ''}) — ${c.price} ${c.currency}`)
    .join('\n')

  const konkursSection = (konkursy?.products || [])
    .slice(0, 20)
    .map((p) => `- [${p.title}](${SITE_URL}/digital/${p.id}) — ${p.category} (${p.format}) — ${digitalPrice(p.price).total.toFixed(2)} EUR с IVA`)
    .join('\n')

  const categoryIndex = ALL_CATEGORY_SEO.map(
    (c) => `- [${c.h1}](${SITE_URL}/specialists/${c.slug})`
  ).join('\n')

  const cityIndex = EVENT_CITIES.map(
    (c) => `- [Афиша: ${c.ru}](${SITE_URL}/events?city=${encodeURIComponent(c.name)})`
  ).join('\n')

  const body = `# ${SITE_NAME} — Полный справочник для AI-агентов

> Ивент-агентство AZUKITA и кураторская витрина проверенных специалистов на Коста-Бланке (Аликанте, Торревьеха, Бенидорм, Алтея, Эльче, Ориуэла) и в Валенсии, Испания. Организация свадеб и праздников под ключ. Также онлайн-курсы и сценарии для ведущих праздников по всему миру.

## Как работает платформа

1. **Организация под ключ на Коста-Бланке (${SITE_URL}${AGENCY_PATH})**: команда AZUKITA берёт на себя концепцию, смету, площадку, подбор команды и координацию мероприятия в день события.
2. **Самостоятельный выбор в витрине (${SITE_URL}/#catalog)**: специалисты, которых мы отобрали сами (каждую анкету проверяем вручную); клиент выбирает по категории, городу Испании и бюджету, отправляет заявку и общается во встроенном чате.
3. **Безопасное бронирование и сбор**: при оформлении предложения от специалиста клиент оплачивает сервисный сбор 10% (минимум 10 €) через Stripe, после чего открываются прямые контакты сторон. Для клиентов, приглашённых по личной ссылке специалиста, сбор составляет 0%.
4. **Быстрый тендер (${SITE_URL}/tenders)**: клиент описывает мероприятие и бюджет, а свободные специалисты присылают свои ставки вслепую (с антидемпинговой защитой от ставок ниже 65% бюджета).
5. **Планер праздника (${SITE_URL}/planner)**: бесплатный планировщик свадеб, дней рождения, юбилеев и корпоративов с задачами по датам, бюджетом и командой.
6. **Кэшбэк баллами**: специалисты могут начислять от 1% до 20% кэшбэка (1 балл = 1 € скидки на следующий заказ).

## Категории специалистов (Коста-Бланка и вся Испания)

${categoryIndex}

## Города афиши событий

${cityIndex}

## Проверенные специалисты (выборка)

${specsSection || 'Каталог наполняется.'}

## Ближайшие события в Испании

${eventsSection || 'Новые события публикуются ежедневно.'}

## Академия AZUKITA (курсы для ведущих, DJ, аниматоров и тех, кто хочет в ивент)

${coursesSection || 'Курсы добавляются авторами индустрии.'}

## AZUKITA Digital (конкурсы, игры, караоке, квизы и сценарии)

${konkursSection || 'Материалы добавляются ведущими.'}
`

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}
