// Страницы «организация свадеб и праздников в городе» на испанском и английском.
// У каждого города свой текст: Google не любит одинаковые страницы, где меняется только название.
import type { IntlLang } from './core'

export const CITY_BASE: Record<IntlLang, string> = { es: '/es/organizacion-bodas', en: '/en/wedding-planner' }

type CityText = {
  title: string
  description: string
  h1: string
  intro: string[]
  placesTitle: string
  places: string[]
  faq: { q: string; a: string }[]
}

export type IntlCity = { slug: string; name: string; es: CityText; en: CityText }

export const INTL_CITIES: IntlCity[] = [
  {
    slug: 'alicante',
    name: 'Alicante',
    es: {
      title: 'Organización de bodas y eventos en Alicante | AZUKITA',
      description: 'Wedding planner en Alicante: bodas, cumpleaños y eventos de empresa junto al mar, en fincas y restaurantes. Profesionales verificados y presupuesto gratis.',
      h1: 'Organización de bodas y eventos en Alicante',
      intro: [
        'Alicante lo tiene todo para una celebración: playa en plena ciudad, el Castillo de Santa Bárbara de fondo, restaurantes en el puerto y fincas con jardín a pocos minutos del centro.',
        'Organizamos bodas, cumpleaños, aniversarios y eventos de empresa en Alicante y alrededores, de San Juan y El Campello a las fincas del interior. Nos ocupamos del espacio, el equipo, el presupuesto y la coordinación del día.',
      ],
      placesTitle: 'Dónde celebrar en Alicante',
      places: [
        'Bodas en la playa de San Juan o en El Campello, con ceremonia al atardecer',
        'Fincas y masías con jardín en el interior, para bodas grandes',
        'Restaurantes y terrazas en el puerto y la Explanada',
        'Villas privadas para cumpleaños, aniversarios y cenas de empresa',
      ],
      faq: [
        { q: '¿Cuánto cuesta organizar una boda en Alicante?', a: 'Depende del número de invitados, el espacio y los proveedores. Tras una primera llamada te enviamos un presupuesto detallado con el precio de cada partida.' },
        { q: '¿Organizáis también eventos de empresa en Alicante?', a: 'Sí: cenas de Navidad, team building, presentaciones y fiestas de equipo, con espacio, técnica, presentador y espectáculo.' },
      ],
    },
    en: {
      title: 'Wedding Planner in Alicante, Spain | AZUKITA',
      description: 'English-speaking wedding and event planner in Alicante: beach, villa and finca weddings, birthdays and corporate events. Vetted local vendors. Free quote.',
      h1: 'Wedding and event planner in Alicante',
      intro: [
        'Alicante has everything for a celebration: a city beach, Santa Bárbara Castle as a backdrop, harbour-side restaurants and garden fincas a short drive from the centre. The airport is only about 20 minutes away, which makes it easy for guests flying in from the UK and the rest of Europe.',
        'We plan weddings, birthdays, anniversaries and corporate events in Alicante and nearby, from San Juan and El Campello to the countryside fincas. We take care of the venue, the team, the budget and on-the-day coordination, in English.',
      ],
      placesTitle: 'Where to celebrate in Alicante',
      places: [
        'Beach weddings at San Juan or El Campello with a sunset ceremony',
        'Countryside fincas with gardens for larger weddings',
        'Restaurants and terraces by the marina and the Explanada',
        'Private villas for birthdays, anniversaries and company dinners',
      ],
      faq: [
        { q: 'How much does a wedding in Alicante cost?', a: 'It depends on the number of guests, the venue and the vendors you choose. After a first call we send you a detailed estimate with the price of every item.' },
        { q: 'Can we plan our Alicante wedding from the UK?', a: 'Yes. Most of our international couples plan remotely: we send options online, check venues in person and keep you updated at every step.' },
      ],
    },
  },
  {
    slug: 'torrevieja',
    name: 'Torrevieja',
    es: {
      title: 'Organización de bodas y eventos en Torrevieja | AZUKITA',
      description: 'Organizamos bodas, cumpleaños y fiestas en Torrevieja y Orihuela Costa: espacio, DJ, fotógrafo, decoración y coordinación. Presupuesto gratis.',
      h1: 'Organización de bodas y eventos en Torrevieja',
      intro: [
        'Torrevieja combina playas tranquilas, un paseo marítimo animado, las lagunas rosas y una comunidad internacional muy grande. Muchas de nuestras celebraciones aquí son bodas y fiestas con invitados de varios países.',
        'Organizamos bodas, cumpleaños, aniversarios y fiestas infantiles en Torrevieja, La Mata, Orihuela Costa y Guardamar. Formamos el equipo con profesionales verificados que hablan el idioma de tus invitados.',
      ],
      placesTitle: 'Dónde celebrar en Torrevieja',
      places: [
        'Ceremonias en la playa o en calas como La Mata y Cabo Cervera',
        'Villas con piscina para bodas íntimas y cumpleaños',
        'Restaurantes y terrazas en el paseo marítimo y el puerto',
        'Fincas y salones cerca de Torrevieja para bodas grandes',
      ],
      faq: [
        { q: '¿Trabajáis con invitados de distintos países?', a: 'Sí. Nuestro equipo atiende en español, inglés, ruso y ucraniano, y elegimos presentador y DJ según el idioma de tus invitados.' },
        { q: '¿Organizáis fiestas infantiles en Torrevieja?', a: 'Sí: animadores, espectáculos, talleres y decoración, en casa, en una villa o en un local.' },
      ],
    },
    en: {
      title: 'Wedding Planner in Torrevieja & Orihuela Costa | AZUKITA',
      description: 'English-speaking wedding and party planner in Torrevieja, La Mata and Orihuela Costa: villa and beach weddings, birthdays and family celebrations. Free quote.',
      h1: 'Wedding and event planner in Torrevieja',
      intro: [
        'Torrevieja combines quiet beaches, a lively seafront promenade, the famous pink salt lakes and one of the biggest British and international communities on the Costa Blanca. Alicante airport is around 40 minutes away.',
        'We plan weddings, vow renewals, birthdays, anniversaries and children’s parties in Torrevieja, La Mata, Orihuela Costa and Guardamar. Your team is made of vetted local vendors who speak your guests’ language.',
      ],
      placesTitle: 'Where to celebrate in Torrevieja',
      places: [
        'Beach ceremonies at La Mata or Cabo Cervera',
        'Private villas with a pool for intimate weddings and birthdays',
        'Seafront restaurants and terraces by the marina',
        'Fincas and venues near Torrevieja for larger weddings',
      ],
      faq: [
        { q: 'Do you plan vow renewals and small weddings in Torrevieja?', a: 'Yes. Many couples living on the Costa Blanca choose an intimate celebration at a villa or on the beach, and we can organise a symbolic ceremony with a celebrant.' },
        { q: 'Do you organise children’s parties in Torrevieja?', a: 'Yes: entertainers, shows, workshops and decorations, at home, at a villa or at a venue.' },
      ],
    },
  },
  {
    slug: 'benidorm',
    name: 'Benidorm',
    es: {
      title: 'Organización de bodas y eventos en Benidorm | AZUKITA',
      description: 'Bodas, cumpleaños y eventos de empresa en Benidorm: hoteles, terrazas con vistas y villas. Presentador, DJ, show y coordinación. Presupuesto gratis.',
      h1: 'Organización de bodas y eventos en Benidorm',
      intro: [
        'Benidorm es la ciudad de los grandes eventos de la Costa Blanca: hoteles con salones para cientos de invitados, terrazas con vistas al skyline y a la Sierra Helada, y playas con ambiente todo el año.',
        'Organizamos bodas, fiestas de cumpleaños, despedidas, cenas de empresa y eventos con espectáculo en Benidorm y alrededores, de La Nucía a L’Alfàs del Pi.',
      ],
      placesTitle: 'Dónde celebrar en Benidorm',
      places: [
        'Hoteles y salones para bodas y eventos de empresa grandes',
        'Terrazas y rooftops con vistas al mar y al skyline',
        'Villas en la sierra para celebraciones privadas',
        'Restaurantes junto a la playa de Levante y Poniente',
      ],
      faq: [
        { q: '¿Podéis organizar un evento de empresa grande en Benidorm?', a: 'Sí. Buscamos el hotel o el espacio, montamos el guion, la técnica, el presentador y el espectáculo, y coordinamos el día.' },
        { q: '¿Qué espectáculos podéis traer?', a: 'Artistas, bailarines, magos, música en directo, saxofonistas y DJ, todos verificados por nosotros.' },
      ],
    },
    en: {
      title: 'Wedding & Event Planner in Benidorm | AZUKITA',
      description: 'Weddings, birthday parties and corporate events in Benidorm: hotels, rooftop terraces and villas. Hosts, DJs, shows and coordination in English. Free quote.',
      h1: 'Wedding and event planner in Benidorm',
      intro: [
        'Benidorm is the Costa Blanca’s city of big events: hotels with ballrooms for hundreds of guests, rooftop terraces looking over the skyline and the Serra Gelada, and beaches that stay lively all year. Alicante airport is about 45 minutes away.',
        'We plan weddings, birthday parties, hen and stag celebrations, company dinners and events with live entertainment in Benidorm and nearby, from La Nucía to L’Alfàs del Pi.',
      ],
      placesTitle: 'Where to celebrate in Benidorm',
      places: [
        'Hotels and ballrooms for large weddings and corporate events',
        'Rooftops and terraces with sea and skyline views',
        'Hillside villas for private celebrations',
        'Beachfront restaurants on Levante and Poniente beaches',
      ],
      faq: [
        { q: 'Can you organise a large corporate event in Benidorm?', a: 'Yes. We find the hotel or venue, write the running order, arrange AV, host and entertainment, and coordinate the day.' },
        { q: 'What kind of entertainment can you provide?', a: 'Performers, dancers, magicians, live musicians, saxophonists and DJs, all personally vetted by us.' },
      ],
    },
  },
  {
    slug: 'altea',
    name: 'Altea',
    es: {
      title: 'Organización de bodas en Altea | AZUKITA',
      description: 'Bodas en Altea: casco antiguo blanco, villas con vistas al mar y calas. Organización integral, decoración, música, foto y coordinación. Presupuesto gratis.',
      h1: 'Organización de bodas y eventos en Altea',
      intro: [
        'Altea es uno de los lugares más bonitos de la Costa Blanca para casarse: el casco antiguo blanco con la iglesia de cúpulas azules, villas en las colinas con vistas al Mediterráneo y calas tranquilas.',
        'Organizamos bodas íntimas y grandes, preboda, cenas de bienvenida y celebraciones familiares en Altea, Albir y Calpe, con decoración, música, fotógrafo y coordinación del día.',
      ],
      placesTitle: 'Dónde celebrar en Altea',
      places: [
        'Villas privadas en Altea Hills con vistas al mar',
        'Restaurantes y terrazas en el casco antiguo',
        'Ceremonias junto al mar en calas de Altea y el Albir',
        'Fincas en el interior, entre Altea y Polop',
      ],
      faq: [
        { q: '¿Se puede hacer una boda en una villa privada en Altea?', a: 'Sí. Buscamos la villa, comprobamos los permisos y el ruido, y organizamos catering, mobiliario, decoración y música.' },
        { q: '¿Organizáis también la cena de bienvenida o el brunch del día siguiente?', a: 'Sí, podemos organizar todo el fin de semana de boda para vosotros y vuestros invitados.' },
      ],
    },
    en: {
      title: 'Wedding Planner in Altea, Costa Blanca | AZUKITA',
      description: 'Plan your wedding in Altea: whitewashed old town, sea-view villas and coves. Full-service planning, decor, music, photo and coordination in English. Free quote.',
      h1: 'Wedding planner in Altea',
      intro: [
        'Altea is one of the most beautiful places on the Costa Blanca to get married: a whitewashed old town crowned by the blue-domed church, hillside villas looking over the Mediterranean and quiet coves. Alicante airport is about an hour away.',
        'We plan intimate and large weddings, welcome dinners, next-day brunches and family celebrations in Altea, Albir and Calpe, with decor, music, photography and on-the-day coordination.',
      ],
      placesTitle: 'Where to celebrate in Altea',
      places: [
        'Private villas in Altea Hills with sea views',
        'Restaurants and terraces in the old town',
        'Seaside ceremonies in the coves of Altea and Albir',
        'Countryside fincas between Altea and Polop',
      ],
      faq: [
        { q: 'Can we get married at a private villa in Altea?', a: 'Yes. We find the villa, check permissions and noise rules, and arrange catering, furniture, decor and music.' },
        { q: 'Can you plan the whole wedding weekend?', a: 'Yes: welcome drinks, the wedding day and a next-day brunch or boat trip for you and your guests.' },
      ],
    },
  },
  {
    slug: 'elche',
    name: 'Elche',
    es: {
      title: 'Organización de bodas y eventos en Elche | AZUKITA',
      description: 'Bodas, comuniones, cumpleaños y eventos de empresa en Elche: huertos de palmeras, fincas y salones. Equipo verificado y presupuesto gratis.',
      h1: 'Organización de bodas y eventos en Elche',
      intro: [
        'Elche tiene un escenario único para celebrar: el Palmeral, Patrimonio de la Humanidad, con huertos de palmeras que se convierten en jardines para bodas y eventos. A pocos minutos están las playas de Arenales del Sol y Santa Pola.',
        'Organizamos bodas, comuniones, bautizos, cumpleaños y eventos de empresa en Elche, Santa Pola y Crevillent, desde la búsqueda del espacio hasta la coordinación del día.',
      ],
      placesTitle: 'Dónde celebrar en Elche',
      places: [
        'Huertos de palmeras y jardines para ceremonias al aire libre',
        'Fincas y salones para bodas y comuniones',
        'Restaurantes junto al mar en Arenales del Sol y Santa Pola',
        'Espacios para eventos de empresa cerca del aeropuerto',
      ],
      faq: [
        { q: '¿Organizáis comuniones y bautizos en Elche?', a: 'Sí: buscamos el restaurante o la finca, el menú, la decoración, el fotógrafo y la animación para los niños.' },
        { q: '¿El aeropuerto está cerca?', a: 'Sí, el aeropuerto de Alicante-Elche está a unos 15 minutos, cómodo para invitados que vienen de fuera.' },
      ],
    },
    en: {
      title: 'Wedding & Event Planner in Elche | AZUKITA',
      description: 'Weddings, christenings, birthdays and corporate events in Elche: palm grove gardens, fincas and venues near Alicante-Elche airport. Free quote in English.',
      h1: 'Wedding and event planner in Elche',
      intro: [
        'Elche has a setting like nowhere else: the UNESCO-listed Palm Grove, with walled palm gardens that become stunning spaces for weddings and events. The Arenales del Sol and Santa Pola beaches are just minutes away, and Alicante-Elche airport is about 15 minutes from the city.',
        'We plan weddings, christenings, birthdays and corporate events in Elche, Santa Pola and Crevillent, from finding the venue to coordinating the day.',
      ],
      placesTitle: 'Where to celebrate in Elche',
      places: [
        'Palm grove gardens for outdoor ceremonies',
        'Fincas and banqueting venues for weddings and family events',
        'Seaside restaurants in Arenales del Sol and Santa Pola',
        'Corporate event spaces close to the airport',
      ],
      faq: [
        { q: 'Is Elche convenient for guests flying in?', a: 'Very: Alicante-Elche airport is about 15 minutes away, so guests can land and be at the celebration the same day.' },
        { q: 'Do you organise christenings and family celebrations?', a: 'Yes: we find the restaurant or finca, menu, decor, photographer and children’s entertainment.' },
      ],
    },
  },
  {
    slug: 'orihuela',
    name: 'Orihuela',
    es: {
      title: 'Organización de bodas y eventos en Orihuela y Orihuela Costa | AZUKITA',
      description: 'Bodas, cumpleaños y fiestas en Orihuela y Orihuela Costa: casco histórico, campos de golf, villas y playas. Equipo verificado y presupuesto gratis.',
      h1: 'Organización de bodas y eventos en Orihuela',
      intro: [
        'Orihuela reúne dos mundos: un casco histórico con catedral, palacios y huertas, y Orihuela Costa, con playas, calas y campos de golf donde vive una gran comunidad internacional.',
        'Organizamos bodas, renovaciones de votos, cumpleaños, aniversarios y fiestas infantiles en Orihuela, Orihuela Costa, Campoamor, Cabo Roig y Villamartín.',
      ],
      placesTitle: 'Dónde celebrar en Orihuela',
      places: [
        'Clubes de golf y sus restaurantes, para bodas y eventos',
        'Villas con piscina en Orihuela Costa',
        'Calas y playas de Cabo Roig y Campoamor',
        'Fincas entre huertas en el interior de la Vega Baja',
      ],
      faq: [
        { q: '¿Organizáis bodas en campos de golf?', a: 'Sí. Te ayudamos a elegir el club, el menú y la decoración, y coordinamos al equipo el día de la boda.' },
        { q: '¿Trabajáis en toda la Vega Baja?', a: 'Sí: Orihuela, Orihuela Costa, Torrevieja, Guardamar, Pilar de la Horadada y alrededores.' },
      ],
    },
    en: {
      title: 'Wedding Planner in Orihuela Costa & Orihuela | AZUKITA',
      description: 'English-speaking wedding and party planner in Orihuela Costa, Campoamor, Cabo Roig and Villamartín: golf clubs, villas and beaches. Free quote.',
      h1: 'Wedding and event planner in Orihuela Costa',
      intro: [
        'Orihuela offers two worlds: a historic old town with a cathedral, palaces and orchards, and Orihuela Costa, with beaches, coves and golf courses that are home to a large British and international community. Alicante and Murcia airports are both within about 45 minutes.',
        'We plan weddings, vow renewals, birthdays, anniversaries and children’s parties in Orihuela, Orihuela Costa, Campoamor, Cabo Roig and Villamartín.',
      ],
      placesTitle: 'Where to celebrate in Orihuela',
      places: [
        'Golf clubs and their restaurants for weddings and events',
        'Villas with pools on Orihuela Costa',
        'Coves and beaches at Cabo Roig and Campoamor',
        'Countryside fincas in the Vega Baja',
      ],
      faq: [
        { q: 'Can we have our wedding at a golf club?', a: 'Yes. We help you choose the club, menu and styling, and coordinate the whole team on the day.' },
        { q: 'Which areas around Orihuela do you cover?', a: 'Orihuela, Orihuela Costa, Torrevieja, Guardamar, Pilar de la Horadada and nearby towns.' },
      ],
    },
  },
  {
    slug: 'valencia',
    name: 'Valencia',
    es: {
      title: 'Organización de bodas y eventos en Valencia | AZUKITA',
      description: 'Bodas, cumpleaños y eventos de empresa en Valencia: masías, playas, la Albufera y espacios modernos. Equipo verificado y presupuesto gratis.',
      h1: 'Organización de bodas y eventos en Valencia',
      intro: [
        'Valencia ofrece de todo para una celebración: masías y alquerías entre huertas, playas como la Malvarrosa y El Saler, atardeceres en la Albufera y espacios modernos junto a la Ciudad de las Artes y las Ciencias.',
        'Organizamos bodas, cumpleaños, aniversarios y eventos de empresa en Valencia y alrededores, con profesionales verificados y coordinación del día.',
      ],
      placesTitle: 'Dónde celebrar en Valencia',
      places: [
        'Masías y alquerías con jardín para bodas',
        'Restaurantes y chiringuitos en la playa de la Malvarrosa',
        'Ceremonias al atardecer en la Albufera y El Saler',
        'Espacios modernos para eventos de empresa',
      ],
      faq: [
        { q: '¿Trabajáis en Valencia ciudad?', a: 'Sí. Aunque nuestra base está en la Costa Blanca, organizamos bodas y eventos en Valencia y su provincia.' },
        { q: '¿Cómo pido un presupuesto?', a: 'Rellena el formulario de esta página o escríbenos por WhatsApp y te enviaremos un primer presupuesto.' },
      ],
    },
    en: {
      title: 'Wedding & Event Planner in Valencia, Spain | AZUKITA',
      description: 'Weddings, birthdays and corporate events in Valencia: countryside masías, beaches, the Albufera lagoon and modern venues. English-speaking team. Free quote.',
      h1: 'Wedding and event planner in Valencia',
      intro: [
        'Valencia has something for every celebration: traditional masías surrounded by orchards, city beaches like La Malvarrosa and El Saler, sunsets over the Albufera lagoon and modern venues near the City of Arts and Sciences. Valencia airport is about 20 minutes from the centre.',
        'We plan weddings, birthdays, anniversaries and corporate events in Valencia and the surrounding area, with vetted vendors and on-the-day coordination in English.',
      ],
      placesTitle: 'Where to celebrate in Valencia',
      places: [
        'Masías and country houses with gardens for weddings',
        'Beach restaurants at La Malvarrosa',
        'Sunset ceremonies by the Albufera and El Saler',
        'Modern spaces for corporate events',
      ],
      faq: [
        { q: 'Do you work in Valencia city?', a: 'Yes. We are based on the Costa Blanca, but we also plan weddings and events in Valencia and its province.' },
        { q: 'How do I get a quote?', a: 'Send the form on this page or message us on WhatsApp and we will prepare a first estimate.' },
      ],
    },
  },
]

export const cityPaths = (slug: string): Record<IntlLang, string> => ({ es: `${CITY_BASE.es}/${slug}`, en: `${CITY_BASE.en}/${slug}` })
export const findCity = (slug: string) => INTL_CITIES.find((c) => c.slug === slug)
