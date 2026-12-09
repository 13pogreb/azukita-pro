// Категории специалистов. value хранится в базе, label показывается в кабинете.
export const SPECIALIST_CATEGORIES = [
  { value: 'Ведущий', label: 'Ведущий / MC' },
  { value: 'DJ', label: 'DJ / Музыкант' },
  { value: 'Фотограф', label: 'Фотограф' },
  { value: 'Видеограф', label: 'Видеограф' },
  { value: 'Декоратор', label: 'Декоратор' },
  { value: 'Артист', label: 'Артист / Шоу' },
  { value: 'Кейтеринг', label: 'Кейтеринг' },
  { value: 'Прокат звука', label: 'Прокат звука' },
  { value: 'Музыкант', label: 'Музыкант' },
  { value: 'Вокалист', label: 'Вокалист' },
  { value: 'Саксофонист', label: 'Саксофонист' },
  { value: 'Кавер-группа', label: 'Кавер-группа' },
  { value: 'Церемониймейстер', label: 'Церемониймейстер' },
  { value: 'Контент-мейкер', label: 'Контент-мейкер' },
  { value: 'Фотобудка', label: 'Фотобудка' },
  { value: 'Аэросъёмка', label: 'Аэросъёмка' },
  { value: 'Координатор', label: 'Координатор' },
  { value: 'Флорист', label: 'Флорист' },
  { value: 'Прокат декора', label: 'Прокат декора' },
  { value: 'Площадка', label: 'Площадка' },
  { value: 'Аниматор', label: 'Аниматор' },
  { value: 'Фокусник', label: 'Фокусник' },
  { value: 'Танцевальное шоу', label: 'Танцевальное шоу' },
  { value: 'Детские праздники', label: 'Детские праздники' },
  { value: 'Шоу мыльных пузырей', label: 'Шоу мыльных пузырей' },
  { value: 'Квизы и игры', label: 'Квизы и игры' },
  { value: 'Кондитер', label: 'Кондитер' },
  { value: 'Бармен', label: 'Бармен' },
  { value: 'Кальянный кейтеринг', label: 'Кальянный кейтеринг' },
  { value: 'Повар', label: 'Повар' },
  { value: 'Световое оборудование', label: 'Световое оборудование' },
  { value: 'Технический специалист', label: 'Технический специалист' },
  { value: 'Прокат мебели', label: 'Прокат мебели' },
  { value: 'Трансфер', label: 'Трансфер' },
  { value: 'Прокат транспорта', label: 'Прокат транспорта' },
  { value: 'Визажист', label: 'Визажист' },
  { value: 'Стилист', label: 'Стилист' },
  { value: 'Парикмахер', label: 'Парикмахер' },
]

// Группы для каталога; значения прежних категорий не меняются.
export const CATEGORY_GROUPS = [
  {
    "label": "Ведущие и музыка",
    "values": [
      "Ведущий",
      "DJ",
      "Музыкант",
      "Вокалист",
      "Саксофонист",
      "Кавер-группа",
      "Церемониймейстер"
    ]
  },
  {
    "label": "Фото и видео",
    "values": [
      "Фотограф",
      "Видеограф",
      "Контент-мейкер",
      "Фотобудка",
      "Аэросъёмка"
    ]
  },
  {
    "label": "Организация и оформление",
    "values": [
      "Декоратор",
      "Координатор",
      "Флорист",
      "Прокат декора",
      "Площадка"
    ]
  },
  {
    "label": "Шоу и развлечения",
    "values": [
      "Артист",
      "Аниматор",
      "Фокусник",
      "Танцевальное шоу",
      "Детские праздники",
      "Шоу мыльных пузырей",
      "Квизы и игры"
    ]
  },
  {
    "label": "Еда и напитки",
    "values": [
      "Кейтеринг",
      "Кондитер",
      "Бармен",
      "Кальянный кейтеринг",
      "Повар"
    ]
  },
  {
    "label": "Техника и логистика",
    "values": [
      "Прокат звука",
      "Световое оборудование",
      "Технический специалист",
      "Прокат мебели",
      "Трансфер",
      "Прокат транспорта"
    ]
  },
  {
    "label": "Красота и стиль",
    "values": [
      "Визажист",
      "Стилист",
      "Парикмахер"
    ]
  }
]

export const POPULAR_CATEGORIES = ["Ведущий","DJ","Фотограф","Видеограф","Декоратор","Артист","Координатор"]

// Категории, скрытые из общего каталога подрядчиков (включая старые анкеты)
export const HIDDEN_SPECIALIST_CATEGORIES = ['Организатор']

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Точный UUID анкеты агентства AZUKITA из переменной окружения
export function getAzukitaProfileId(): string | null {
  const raw = (
    process.env.AZUKITA_PROFILE_ID ||
    process.env.NEXT_PUBLIC_AZUKITA_PROFILE_ID ||
    ''
  ).trim()
  return UUID_RE.test(raw) ? raw : null
}

export function isAzukitaProfile(id: string | null | undefined): boolean {
  const target = getAzukitaProfileId()
  return Boolean(target && id && id === target)
}

// В колонке profiles.category несколько категорий хранятся через запятую: "Ведущий, DJ"
export function parseCategories(value: string | null | undefined): string[] {
  if (!value) return []
  return value
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
}

export function stripHiddenCategories(value: string | null | undefined): string[] {
  return parseCategories(value).filter((c) => !HIDDEN_SPECIALIST_CATEGORIES.includes(c))
}

export function formatPublicCategories(value: string | null | undefined): string {
  return stripHiddenCategories(value).join(', ')
}

export function joinCategories(list: string[]): string {
  return list.join(', ')
}

export interface CategorySeo {
  value: string
  label: string
  slug: string
  plural: string
  h1: string
  title: string
  description: string
  intro: string
}

const CATEGORY_SEO_OVERRIDES: Record<string, { slug: string; plural: string; h1?: string }> = {
  'Ведущий': { slug: 'vedushchiy', plural: 'Ведущие и MC', h1: 'Ведущие и MC на свадьбы и мероприятия на Коста-Бланке и в Испании' },
  'DJ': { slug: 'dj', plural: 'DJ на праздники и свадьбы', h1: 'DJ и диджеи на свадьбы, вечеринки и ивенты на Коста-Бланке и в Испании' },
  'Фотограф': { slug: 'fotograf', plural: 'Фотографы', h1: 'Свадебные и ивент-фотографы на Коста-Бланке и в Испании' },
  'Видеограф': { slug: 'videograf', plural: 'Видеографы', h1: 'Видеографы на свадьбы и мероприятия на Коста-Бланке и в Испании' },
  'Декоратор': { slug: 'dekorator', plural: 'Декораторы', h1: 'Декораторы и оформление мероприятий на Коста-Бланке и в Испании' },
  'Артист': { slug: 'artist', plural: 'Артисты и шоу-программы', h1: 'Артисты и шоу на праздники на Коста-Бланке и в Испании' },
  'Кейтеринг': { slug: 'keytering', plural: 'Кейтеринг и выездное питание' },
  'Прокат звука': { slug: 'prokat-zvuka', plural: 'Прокат звука и аудиооборудования' },
  'Музыкант': { slug: 'muzykant', plural: 'Живые музыканты' },
  'Вокалист': { slug: 'vokalist', plural: 'Вокалисты и певцы' },
  'Саксофонист': { slug: 'saksofonist', plural: 'Саксофонисты на welcome и банкет' },
  'Кавер-группа': { slug: 'kaver-gruppa', plural: 'Кавер-группы' },
  'Церемониймейстер': { slug: 'tseremoniymeyster', plural: 'Церемониймейстеры' },
  'Контент-мейкер': { slug: 'kontent-meyker', plural: 'Свадебные контент-мейкеры' },
  'Фотобудка': { slug: 'fotobudka', plural: 'Фотобудки и 360-спиннеры' },
  'Аэросъёмка': { slug: 'aerosyomka', plural: 'Аэросъёмка с дрона' },
  'Координатор': { slug: 'koordinator', plural: 'Координаторы мероприятий' },
  'Флорист': { slug: 'florist', plural: 'Свадебные и ивент-флористы' },
  'Прокат декора': { slug: 'prokat-dekora', plural: 'Аренда и прокат декора' },
  'Площадка': { slug: 'ploshchadka', plural: 'Площадки для мероприятий' },
  'Аниматор': { slug: 'animator', plural: 'Аниматоры на праздники' },
  'Фокусник': { slug: 'fokusnik', plural: 'Фокусники и иллюзионисты' },
  'Танцевальное шоу': { slug: 'tantsevalnoe-shou', plural: 'Танцевальные шоу-коллективы' },
  'Детские праздники': { slug: 'detskie-prazdniki', plural: 'Организация детских праздников' },
  'Шоу мыльных пузырей': { slug: 'shou-mylnykh-puzyrey', plural: 'Шоу мыльных пузырей' },
  'Квизы и игры': { slug: 'kvizy-i-igry', plural: 'Ведущие квизов и игр' },
  'Кондитер': { slug: 'konditer', plural: 'Кондитеры и свадебные торты' },
  'Бармен': { slug: 'barmen', plural: 'Выездные бармены и коктейль-шоу' },
  'Кальянный кейтеринг': { slug: 'kalyannyy-keytering', plural: 'Кальянный кейтеринг' },
  'Повар': { slug: 'povar', plural: 'Шеф-повара на выезд' },
  'Световое оборудование': { slug: 'svetovoe-oborudovanie', plural: 'Световое оборудование и свет для ивентов' },
  'Технический специалист': { slug: 'tekhnicheskiy-spetsialist', plural: 'Технические специалисты и звукорежиссёры' },
  'Прокат мебели': { slug: 'prokat-mebeli', plural: 'Аренда и прокат мебели для мероприятий' },
  'Трансфер': { slug: 'transfer', plural: 'Трансфер для гостей и VIP' },
  'Прокат транспорта': { slug: 'prokat-transporta', plural: 'Аренда свадебного и VIP-транспорта' },
  'Визажист': { slug: 'vizazhist', plural: 'Свадебные и ивент-визажисты' },
  'Стилист': { slug: 'stilist', plural: 'Стилисты для праздников и съёмок' },
  'Парикмахер': { slug: 'parikmakher', plural: 'Свадебные парикмахеры и причёски' },
}

export const ALL_CATEGORY_SEO: CategorySeo[] = SPECIALIST_CATEGORIES.map((c) => {
  const ov = CATEGORY_SEO_OVERRIDES[c.value] || { slug: encodeURIComponent(c.value), plural: c.label }
  const h1 = ov.h1 || `${ov.plural} на Коста-Бланке и в Испании`
  const title = `${ov.plural} на Коста-Бланке и в Испании — цены, анкеты`
  const description = `${ov.plural} на Коста-Бланке и в Испании (Аликанте, Торревьеха, Бенидорм, Алтея, Валенсия): проверенные анкеты, пакеты услуг, цены и прямые заявки на AZUKITA PRO.`
  const intro = `Каталог проверенных специалистов направления «${c.label}» на Коста-Бланке и в Валенсии (Аликанте, Торревьеха, Бенидорм, Алтея, Эльче, Ориуэла, Валенсия), а также в других городах Испании. Вы можете сравнить цены, изучить портфолио и отзывы, отправить заявку напрямую или запустить быстрый тендер под ваш бюджет.`
  return {
    value: c.value,
    label: c.label,
    slug: ov.slug,
    plural: ov.plural,
    h1,
    title,
    description,
    intro,
  }
})

export function categorySlug(value: string): string {
  return CATEGORY_SEO_OVERRIDES[value]?.slug || encodeURIComponent(value)
}

export function categoryBySlug(slug: string): CategorySeo | null {
  const decoded = decodeURIComponent(slug).trim()
  return (
    ALL_CATEGORY_SEO.find((c) => c.slug === slug || c.slug === decoded || c.value.toLowerCase() === decoded.toLowerCase()) ||
    null
  )
}

