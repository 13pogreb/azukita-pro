// Категории специалистов на испанском и английском: ключ — значение категории в базе (lib/categories.ts).
import { parseCategories } from '@/lib/categories'
import type { IntlLang } from './core'

type Names = { one: string; many: string; slug: string }

export const INTL_CATEGORIES: Record<string, Record<IntlLang, Names>> = {
  "Ведущий": { es: { one: "Maestro/a de ceremonias", many: "Maestros de ceremonias", slug: "maestros-de-ceremonias" }, en: { one: "Host / MC", many: "Hosts & MCs", slug: "hosts-mcs" } },
  "DJ": { es: { one: "DJ", many: "DJ para bodas y fiestas", slug: "dj-para-bodas-y-fiestas" }, en: { one: "DJ", many: "Wedding & party DJs", slug: "wedding-party-djs" } },
  "Фотограф": { es: { one: "Fotografía", many: "Fotógrafos de bodas y eventos", slug: "fotografos-de-bodas-y-eventos" }, en: { one: "Photographer", many: "Wedding & event photographers", slug: "wedding-event-photographers" } },
  "Видеограф": { es: { one: "Vídeo", many: "Videógrafos de bodas y eventos", slug: "videografos-de-bodas-y-eventos" }, en: { one: "Videographer", many: "Wedding & event videographers", slug: "wedding-event-videographers" } },
  "Декоратор": { es: { one: "Decoración", many: "Decoración de bodas y eventos", slug: "decoracion-de-bodas-y-eventos" }, en: { one: "Decorator", many: "Wedding & event decorators", slug: "wedding-event-decorators" } },
  "Артист": { es: { one: "Artista", many: "Artistas y espectáculos", slug: "artistas-y-espectaculos" }, en: { one: "Performer", many: "Performers & shows", slug: "performers-shows" } },
  "Кейтеринг": { es: { one: "Catering", many: "Catering para eventos", slug: "catering-para-eventos" }, en: { one: "Catering", many: "Event catering", slug: "event-catering" } },
  "Прокат звука": { es: { one: "Alquiler de sonido", many: "Alquiler de sonido", slug: "alquiler-de-sonido" }, en: { one: "Sound hire", many: "Sound equipment hire", slug: "sound-equipment-hire" } },
  "Музыкант": { es: { one: "Música en directo", many: "Música en directo", slug: "musica-en-directo" }, en: { one: "Musician", many: "Live musicians", slug: "live-musicians" } },
  "Вокалист": { es: { one: "Cantante", many: "Cantantes para bodas y eventos", slug: "cantantes-para-bodas-y-eventos" }, en: { one: "Singer", many: "Wedding & event singers", slug: "wedding-event-singers" } },
  "Саксофонист": { es: { one: "Saxofonista", many: "Saxofonistas", slug: "saxofonistas" }, en: { one: "Saxophonist", many: "Saxophonists", slug: "saxophonists" } },
  "Кавер-группа": { es: { one: "Grupo de versiones", many: "Grupos de versiones", slug: "grupos-de-versiones" }, en: { one: "Cover band", many: "Cover bands", slug: "cover-bands" } },
  "Церемониймейстер": { es: { one: "Oficiante de ceremonia", many: "Oficiantes de ceremonia", slug: "oficiantes-de-ceremonia" }, en: { one: "Celebrant", many: "Wedding celebrants", slug: "wedding-celebrants" } },
  "Контент-мейкер": { es: { one: "Contenido para redes", many: "Creadores de contenido para bodas", slug: "creadores-de-contenido-para-bodas" }, en: { one: "Content creator", many: "Wedding content creators", slug: "wedding-content-creators" } },
  "Фотобудка": { es: { one: "Fotomatón", many: "Fotomatón y plataforma 360", slug: "fotomaton-y-plataforma-360" }, en: { one: "Photo booth", many: "Photo booths & 360 spinners", slug: "photo-booths-360-spinners" } },
  "Аэросъёмка": { es: { one: "Vídeo con dron", many: "Fotografía y vídeo con dron", slug: "fotografia-y-video-con-dron" }, en: { one: "Drone filming", many: "Drone photography & video", slug: "drone-photography-video" } },
  "Координатор": { es: { one: "Coordinación", many: "Coordinadores de bodas y eventos", slug: "coordinadores-de-bodas-y-eventos" }, en: { one: "Coordinator", many: "Wedding & event coordinators", slug: "wedding-event-coordinators" } },
  "Флорист": { es: { one: "Florista", many: "Floristas para bodas y eventos", slug: "floristas-para-bodas-y-eventos" }, en: { one: "Florist", many: "Wedding & event florists", slug: "wedding-event-florists" } },
  "Прокат декора": { es: { one: "Alquiler de decoración", many: "Alquiler de decoración", slug: "alquiler-de-decoracion" }, en: { one: "Decor hire", many: "Decor hire", slug: "decor-hire" } },
  "Площадка": { es: { one: "Espacio para eventos", many: "Espacios y fincas para eventos", slug: "espacios-y-fincas-para-eventos" }, en: { one: "Venue", many: "Wedding & event venues", slug: "wedding-event-venues" } },
  "Аниматор": { es: { one: "Animación infantil", many: "Animadores infantiles", slug: "animadores-infantiles" }, en: { one: "Children's entertainer", many: "Children's entertainers", slug: "childrens-entertainers" } },
  "Фокусник": { es: { one: "Magia", many: "Magos e ilusionistas", slug: "magos-e-ilusionistas" }, en: { one: "Magician", many: "Magicians", slug: "magicians" } },
  "Танцевальное шоу": { es: { one: "Espectáculo de baile", many: "Espectáculos de baile", slug: "espectaculos-de-baile" }, en: { one: "Dance show", many: "Dance shows", slug: "dance-shows" } },
  "Детские праздники": { es: { one: "Fiestas infantiles", many: "Fiestas infantiles", slug: "fiestas-infantiles" }, en: { one: "Children's parties", many: "Children's party planners", slug: "childrens-party-planners" } },
  "Шоу мыльных пузырей": { es: { one: "Espectáculo de pompas", many: "Espectáculos de pompas de jabón", slug: "espectaculos-de-pompas-de-jabon" }, en: { one: "Bubble show", many: "Bubble shows", slug: "bubble-shows" } },
  "Квизы и игры": { es: { one: "Quiz y juegos", many: "Quiz y juegos para eventos", slug: "quiz-y-juegos-para-eventos" }, en: { one: "Quizzes & games", many: "Quiz & game hosts", slug: "quiz-game-hosts" } },
  "Кондитер": { es: { one: "Repostería", many: "Tartas y repostería", slug: "tartas-y-reposteria" }, en: { one: "Cake maker", many: "Wedding & party cakes", slug: "wedding-party-cakes" } },
  "Бармен": { es: { one: "Barra y cócteles", many: "Barman y coctelería para eventos", slug: "barman-y-cocteleria-para-eventos" }, en: { one: "Bartender", many: "Mobile bartenders", slug: "mobile-bartenders" } },
  "Кальянный кейтеринг": { es: { one: "Servicio de cachimbas", many: "Servicio de cachimbas para eventos", slug: "servicio-de-cachimbas-para-eventos" }, en: { one: "Shisha catering", many: "Shisha catering", slug: "shisha-catering" } },
  "Повар": { es: { one: "Chef a domicilio", many: "Chefs a domicilio", slug: "chefs-a-domicilio" }, en: { one: "Private chef", many: "Private chefs", slug: "private-chefs" } },
  "Световое оборудование": { es: { one: "Iluminación", many: "Iluminación para eventos", slug: "iluminacion-para-eventos" }, en: { one: "Lighting", many: "Event lighting", slug: "event-lighting" } },
  "Технический специалист": { es: { one: "Técnica de eventos", many: "Técnicos de sonido y eventos", slug: "tecnicos-de-sonido-y-eventos" }, en: { one: "Event technician", many: "Sound & event technicians", slug: "sound-event-technicians" } },
  "Прокат мебели": { es: { one: "Alquiler de mobiliario", many: "Alquiler de mobiliario", slug: "alquiler-de-mobiliario" }, en: { one: "Furniture hire", many: "Event furniture hire", slug: "event-furniture-hire" } },
  "Трансфер": { es: { one: "Traslados", many: "Traslados para invitados", slug: "traslados-para-invitados" }, en: { one: "Transfers", many: "Guest transfers", slug: "guest-transfers" } },
  "Прокат транспорта": { es: { one: "Alquiler de vehículos", many: "Coches de boda y vehículos VIP", slug: "coches-de-boda-y-vehiculos-vip" }, en: { one: "Vehicle hire", many: "Wedding & VIP car hire", slug: "wedding-vip-car-hire" } },
  "Визажист": { es: { one: "Maquillaje", many: "Maquillaje para novias y eventos", slug: "maquillaje-para-novias-y-eventos" }, en: { one: "Make-up artist", many: "Bridal & event make-up artists", slug: "bridal-event-make-up-artists" } },
  "Стилист": { es: { one: "Estilismo", many: "Estilistas", slug: "estilistas" }, en: { one: "Stylist", many: "Stylists", slug: "stylists" } },
  "Парикмахер": { es: { one: "Peluquería", many: "Peluquería para novias y eventos", slug: "peluqueria-para-novias-y-eventos" }, en: { one: "Hairstylist", many: "Wedding hairstylists", slug: "wedding-hairstylists" } },
}

export type IntlCategory = Names & { value: string }

export function intlCategoryBySlug(lang: IntlLang, slug: string): IntlCategory | null {
  const found = Object.entries(INTL_CATEGORIES).find(([, c]) => c[lang].slug === slug)
  return found ? { value: found[0], ...found[1][lang] } : null
}

const AGENCY_NAME: Record<IntlLang, string> = { es: 'Organización integral de eventos', en: 'Full event planning' }

/** «Ведущий, DJ» → «Maestro de ceremonias, DJ». Категория, которой нет в таблице, пропускается. */
export function intlCategories(lang: IntlLang, value: string | null | undefined): string {
  if (value === 'Организация под ключ') return AGENCY_NAME[lang]
  return parseCategories(value).map((c) => INTL_CATEGORIES[c]?.[lang].one).filter(Boolean).join(', ')
}
