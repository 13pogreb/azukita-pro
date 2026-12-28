// Тексты лендинга AZUKITA Wedding на четырёх языках. EN и UA взяты с языковых версий сайта на Tilda.

export type WeddingLang = 'ru' | 'es' | 'en' | 'ua'

export const WEDDING_LANGS: { lang: WeddingLang; label: string; href: string; title: string }[] = [
  { lang: 'ru', label: 'RU', href: '/wedding', title: 'Русский' },
  { lang: 'es', label: 'ES', href: '/wedding/es', title: 'Español' },
  { lang: 'en', label: 'EN', href: '/wedding/en', title: 'English' },
  { lang: 'ua', label: 'UA', href: '/wedding/ua', title: 'Українська' },
]

type Card = { title: string; text: string[] }

export type WeddingDict = {
  meta: { title: string; description: string }
  nav: { about: string; venues: string; tips: string; menu: string; menuAria: string; back: string }
  hero: { lines: string[]; footnote: string; cta: string }
  services: { title: string; descr: string[]; items: Card[] }
  founder: { name: string; role: string[]; text: string; imgAlt: string }
  why: { title: string; items: Card[] }
  gallery: { aria: string; prev: string; next: string; slide: string; photo: (i: number, total: number) => string }
  form: {
    title: string
    name: string
    phone: string
    submit: string
    sending: string
    success: string
    invalid: string
    failed: string
    whatsapp: string
    whatsappText: string
    consent: string
    eventType: string
    city: string
  }
  faq: { title: string; q: string; a: string; items: { q: string; a: string[] }[] }
  footer: { rights: string }
  // Замены в разметке блоков «Локации» и «Веер»: русский текст оригинала → перевод
  html: [string, string][]
}

export const DICT: Record<WeddingLang, WeddingDict> = {
  ru: {
    meta: {
      title: 'Свадебное агентство на Коста Бланке | AZUKITA Wedding — Организация свадеб в Испании',
      description:
        'Организация свадеб под ключ на Коста-Бланке (Аликанте, Бенидорм, Торревьеха, Алтея): площадка, подрядчики, декор и программа. 7 лет в ивент-сфере. Стоимость организации 10% от бюджета.',
    },
    nav: {
      about: 'О нас',
      venues: 'Свадебные площадки',
      tips: 'Советы по организации',
      menu: 'Меню',
      menuAria: 'Навигационное меню',
      back: 'AZUKITA PRO',
    },
    hero: {
      lines: ['Организация свадеб на Коста-Бланке', 'Площадка, подрядчики, декор и программа. Всё берём на себя.'],
      footnote: '7 лет в ивент-сфере и внимание к каждой паре',
      cta: 'Получить расчет свадьбы',
    },
    services: {
      title: 'Услуги свадебного агентства',
      descr: [
        'Создадим вашу свадьбу в Испании ',
        'от первого «давайте начнём» ',
        'до последнего танца: найдём место, соберём команду, ',
        'продумаем каждую деталь.',
      ],
      items: [
        {
          title: 'Подбор площадки',
          text: ['Найдём то самое место, где вы сразу', 'почувствуете: «Это наше».', 'Услышим ваши мечты', 'и бережно впишем их в бюджет'],
        },
        {
          title: 'Координация свадебного дня',
          text: ['В день свадьбы вы просто счастливы,', 'а всё остальное мы берём на себя.', 'Следим, чтобы каждый подрядчик и каждая', 'минута были на своём месте'],
        },
        {
          title: 'Музыка и Ведущий',
          text: ['Подберём музыку и программу, которые согреют гостей и подарят вашему празднику свой особенный ритм.', 'С душой, а не по шаблону.'],
        },
        {
          title: 'Декор и оформление',
          text: ['Превратим вашу историю в атмосферу:', 'цветы, свет и детали,', 'которые расскажут о вас без слов', 'и останутся в памяти гостей.'],
        },
        {
          title: 'Фото и видео',
          text: ['Соберём команду, которая поймает настоящее: слёзы счастья, смех, взгляды.', 'Чтобы вы могли вернуться', 'в этот день снова и снова.'],
        },
        {
          title: 'Организация мероприятий',
          text: [
            'Продумаем и соединим все детали торжества, чтобы вы ни о чём не тревожились и проживали каждый момент с открытым сердцем.',
            'Стоимость услуги организации 10% от бюджета',
          ],
        },
      ],
    },
    founder: {
      name: 'Анна Вербицкая',
      role: ['Организатор руководитель команды', 'и основатель агентства Azukita Wedding'],
      text: 'Организатор свадеб — человек, который позаботится о всех вопросах организации, проконтролирует время и сделает все необходимые звонки. Наш профессионал будет на связи 24 часа в сутки и будет отвечать на все возникающие вопросы.',
      imgAlt: 'Анна Вербицкая, основатель Azukita Wedding',
    },
    why: {
      title: 'ПОЧЕМУ ВЫБИРАЮТ НАС',
      items: [
        {
          title: 'Знаем испанские свадьбы изнутри',
          text: [
            'Объясним заранее, как проходит банкет в Испании, что с алкоголем и едой на открытой площадке и что можно привезти своё.',
            'Никаких сюрпризов в день свадьбы.',
          ],
        },
        {
          title: 'Площадки под ваш запрос',
          text: [
            'Горная вилла, финка, ресторан у моря и другие места.',
            'Подберём то, что подходит по числу гостей и бюджету, а на ряде площадок можно со своим кейтерингом.',
          ],
        },
        {
          title: 'Профессиональное сопровождение',
          text: ['Мы будем рядом на каждом этапе организации свадьбы, от выбора подрядчиков до координации свадебного дня.'],
        },
      ],
    },
    gallery: {
      aria: 'Фотографии наших свадеб',
      prev: 'Предыдущий слайд',
      next: 'Следующий слайд',
      slide: 'Слайд',
      photo: (i, total) => `Фото ${i} из ${total}`,
    },
    form: {
      title: 'Оставьте заявку на консультацию',
      name: 'Ваше имя',
      phone: 'Ваш телефон',
      submit: 'Отправить',
      sending: 'Отправляем…',
      success: 'Спасибо! Заявка отправлена, Анна свяжется с вами в ближайшее время.',
      invalid: 'Укажите имя и телефон.',
      failed: 'Не удалось отправить заявку.',
      whatsapp: 'Написать в WhatsApp',
      whatsappText: 'Здравствуйте! Хочу узнать про организацию свадьбы в Испании (AZUKITA Wedding).',
      consent:
        'Нажимая на кнопку, вы даете согласие на обработку персональных данных и соглашаетесь c политикой конфиденциальности',
      eventType: 'Свадьба (AZUKITA Wedding)',
      city: 'Испания, Коста Бланка',
    },
    faq: {
      title: 'Частые вопросы',
      q: 'Вопрос:',
      a: 'Ответ:',
      items: [
        {
          q: 'Можно ли организовать свадьбу в Испании удалённо?',
          a: ['Да. Многие пары выбирают площадку и подрядчиков онлайн, а организатор на месте проверяет всё лично и ведёт подготовку.'],
        },
        {
          q: 'За сколько времени нужно начинать подготовку?',
          a: [
            'Обычно за 6-12 месяцев, особенно если свадьба в высокий сезон. Для камерного формата иногда хватает 3-4 месяцев.',
            'Нам удавалось организовать всё и за 1 месяц в срочном порядке.',
          ],
        },
        {
          q: 'Можно ли привезти свой кейтеринг?',
          a: [
            'На некоторых площадках да, например на нашей финке. Но далеко не везде: многие площадки работают только со своим кейтерингом и больше никого не пускают. Условия зависят от конкретного места.',
          ],
        },
      ],
    },
    footer: { rights: 'Все фотографии, тексты и видеоматериалы принадлежат их владельцам и использованы для демонстрации.' },
    html: [],
  },

  es: {
    meta: {
      title: 'Wedding planner en Alicante y la Costa Blanca | AZUKITA Wedding',
      description:
        'Organizamos tu boda junto al mar, en una finca o en un restaurante de la Costa Blanca: espacio, decoración, música, foto y coordinación. Pide presupuesto.',
    },
    nav: {
      about: 'Nosotros',
      venues: 'Espacios para bodas',
      tips: 'Consejos',
      menu: 'Menú',
      menuAria: 'Menú de navegación',
      back: 'AZUKITA PRO',
    },
    hero: {
      lines: ['Organización de bodas en la Costa Blanca', 'Espacio, proveedores, decoración y programa. Nos encargamos de todo.'],
      footnote: '7 años en el sector de los eventos y atención a cada pareja',
      cta: 'Pedir presupuesto de boda',
    },
    services: {
      title: 'Servicios de la agencia de bodas',
      descr: [
        'Hacemos realidad vuestra boda en España, desde el primer «empezamos» hasta el último baile: buscamos el lugar, formamos el equipo y cuidamos cada detalle.',
      ],
      items: [
        {
          title: 'Búsqueda del espacio',
          text: ['Encontraremos ese lugar en el que sentiréis al instante: «Es el nuestro». Escuchamos vuestros sueños y los encajamos con cuidado en el presupuesto.'],
        },
        {
          title: 'Coordinación del día de la boda',
          text: ['El día de la boda vosotros solo tenéis que ser felices; del resto nos ocupamos nosotros. Cuidamos de que cada proveedor y cada minuto estén en su sitio.'],
        },
        {
          title: 'Música y maestro de ceremonias',
          text: ['Elegimos la música y el programa que emocionarán a vuestros invitados y darán a la fiesta un ritmo propio. Con alma, nunca con plantillas.'],
        },
        {
          title: 'Decoración',
          text: ['Convertimos vuestra historia en ambiente: flores, luz y detalles que hablan de vosotros sin palabras y se quedan en la memoria de los invitados.'],
        },
        {
          title: 'Foto y vídeo',
          text: ['Reunimos un equipo que capta lo auténtico: lágrimas de felicidad, risas, miradas. Para que podáis volver a ese día una y otra vez.'],
        },
        {
          title: 'Organización completa',
          text: [
            'Pensamos y conectamos todos los detalles de la celebración para que no os preocupéis de nada y viváis cada momento con el corazón abierto.',
            'Nuestros honorarios de organización son el 10% del presupuesto.',
          ],
        },
      ],
    },
    founder: {
      name: 'Anna Verbytskaia',
      role: ['Organizadora, directora del equipo', 'y fundadora de Azukita Wedding'],
      text: 'Un wedding planner se ocupa de toda la organización, controla los tiempos y hace todas las llamadas necesarias. Nuestro profesional estará disponible las 24 horas para responder a cualquier pregunta.',
      imgAlt: 'Anna Verbytskaia, fundadora de Azukita Wedding',
    },
    why: {
      title: 'POR QUÉ ELEGIRNOS',
      items: [
        {
          title: 'Conocemos las bodas en España desde dentro',
          text: [
            'Os explicamos con antelación cómo funciona el banquete, qué normas hay sobre bebida y comida en espacios al aire libre y qué podéis traer vosotros. Sin sorpresas el día de la boda.',
          ],
        },
        {
          title: 'Espacios a vuestra medida',
          text: [
            'Villas en la montaña, fincas, restaurantes junto al mar y otros lugares. Elegimos según el número de invitados y el presupuesto, y en algunos espacios podéis traer vuestro propio catering.',
          ],
        },
        {
          title: 'Acompañamiento profesional',
          text: ['Estaremos a vuestro lado en cada etapa, desde la elección de proveedores hasta la coordinación del día de la boda.'],
        },
      ],
    },
    gallery: {
      aria: 'Fotos de nuestras bodas',
      prev: 'Diapositiva anterior',
      next: 'Diapositiva siguiente',
      slide: 'Diapositiva',
      photo: (i, total) => `Foto ${i} de ${total}`,
    },
    form: {
      title: 'Pide una consulta',
      name: 'Tu nombre',
      phone: 'Tu teléfono',
      submit: 'Pedir consulta gratis',
      sending: 'Enviando…',
      success: '¡Gracias! Hemos recibido tu solicitud. Anna se pondrá en contacto contigo muy pronto.',
      invalid: 'Indica tu nombre y tu teléfono.',
      failed: 'No se ha podido enviar la solicitud. Inténtalo de nuevo o escríbenos por WhatsApp.',
      whatsapp: 'Escribir por WhatsApp',
      whatsappText: '¡Hola! Quiero información sobre la organización de una boda en España (AZUKITA Wedding).',
      consent: 'Al pulsar el botón, das tu consentimiento para el tratamiento de tus datos personales y aceptas la política de privacidad.',
      eventType: 'Свадьба (AZUKITA Wedding, ES)',
      city: 'Испания, Коста Бланка',
    },
    faq: {
      title: 'Preguntas frecuentes',
      q: 'Pregunta:',
      a: 'Respuesta:',
      items: [
        {
          q: '¿Se puede organizar una boda en España a distancia?',
          a: ['Sí. Muchas parejas eligen el espacio y los proveedores online, mientras nuestra organizadora lo comprueba todo en persona y dirige los preparativos.'],
        },
        {
          q: '¿Con cuánta antelación hay que empezar?',
          a: [
            'Normalmente entre 6 y 12 meses antes, sobre todo en temporada alta. Para una boda íntima a veces bastan 3 o 4 meses.',
            'También hemos llegado a organizarlo todo en un mes, con urgencia.',
          ],
        },
        {
          q: '¿Podemos traer nuestro propio catering?',
          a: [
            'En algunos espacios sí, por ejemplo en nuestra finca. Pero no en todos: muchos trabajan solo con su propio catering y no admiten empresas externas. Las condiciones dependen de cada lugar.',
          ],
        },
      ],
    },
    footer: { rights: 'Todas las fotos, textos y vídeos pertenecen a sus propietarios y se usan con fines de demostración.' },
    html: [
      ['aria-label="Слайды"', 'aria-label="Diapositivas"'],
      ['aria-label="Предыдущий слайд"', 'aria-label="Diapositiva anterior"'],
      ['aria-label="Следующий слайд"', 'aria-label="Diapositiva siguiente"'],
      ['aria-label="Слайд ', 'aria-label="Diapositiva '],
      ['>Наши локации<', '>Nuestros espacios<'],
      ['Места, где рождаются <em>лучшие моменты</em>', 'Lugares donde nacen <em>los mejores momentos</em>'],
      [
        'Это только три примера. <br>Мы работаем со многими площадками в Испании и подберём ту, которая подойдёт именно вам, по числу гостей, бюджету и формату свадьбы.',
        'Estos son solo tres ejemplos. <br>Trabajamos con muchos espacios en España y encontraremos el vuestro según los invitados, el presupuesto y el tipo de boda.',
      ],
      ['</span> Restaurant<', '</span> Restaurante<'],
      ['Тишина гор и ваши самые близкие', 'El silencio de la montaña y los vuestros'],
      [
        'Вилла на 35 спальных мест с двумя бассейнами. Ужин под открытым небом с видом на горы и второй день свадьбы, когда никто никуда не торопится.',
        'Una villa para 35 personas con dos piscinas. Cena al aire libre con vistas a la montaña y un segundo día de boda sin ninguna prisa.',
      ],
      ['>до 50 гостей<', '>hasta 50 invitados<'],
      ['>до 100 гостей<', '>hasta 100 invitados<'],
      ['>до 80 гостей<', '>hasta 80 invitados<'],
      ['>круглый год<', '>todo el año<'],
      ['>бассейн<', '>piscina<'],
      ['>кейтеринг<', '>catering<'],
      ['>банкет<', '>banquete<'],
      ['Финка, где всё можно собрать под себя', 'Una finca para montarlo todo a vuestro gusto'],
      [
        'Финка с двумя зонами для выездной церемонии: выберете ту, где вам хочется сказать «да». Уютная велком-зона встретит гостей, а банкетный зал на 100 человек с профессиональным светом превратит вечер в настоящее шоу. Можно приехать со своим кейтерингом и собрать меню так, как мечтали.',
        'Una finca con dos zonas para la ceremonia: elegid dónde queréis decir «sí, quiero». Una acogedora zona de bienvenida recibe a los invitados y un salón para 100 personas con iluminación profesional convierte la noche en un espectáculo. Podéis traer vuestro catering y crear el menú que soñabais.',
      ],
      ['Свадебный ужин у самого моря', 'Una cena de boda a la orilla del mar'],
      [
        'Свадьба со вкусом Испании. Средиземноморская кухня, свечи,бокалы вина, живая атмосфера иужин, который плавно переходит в ночь.',
        'Una boda con sabor a España: cocina mediterránea, velas, copas de vino, un ambiente alegre y una cena que se alarga hasta la noche.',
      ],
      [' Подробнее ', ' Más información '],
      ['Свадьба вашей мечты в&nbsp;Испании', 'La boda de vuestros sueños en&nbsp;España'],
      [
        'Профессиональная организация торжеств: от концепции и подбора площадки до полной координации свадебного дня.',
        'Organización profesional: desde la idea y la búsqueda del espacio hasta la coordinación completa del día de la boda.',
      ],
      ['Альпийский пейзаж', 'Paisaje alpino'],
      ['Горное озеро с хижиной', 'Lago de montaña con una cabaña'],
      ['Заснеженные вершины', 'Cumbres nevadas'],
      ['Исторический европейский город', 'Ciudad histórica europea'],
      ['Улочки старого города', 'Calles del casco antiguo'],
      ['"Локации"', '"Espacios"'],
      ['>Обсудить свадьбу<', '>Hablemos de vuestra boda<'],
    ],
  },

  en: {
    meta: {
      title: 'Wedding Planner on the Costa Blanca, Spain | AZUKITA Wedding',
      description:
        'Seaside, villa and restaurant weddings on the Costa Blanca, planned for couples from the UK and abroad: venue, decor, music, photo and coordination.',
    },
    nav: {
      about: 'About Us',
      venues: 'Wedding Venues',
      tips: 'Planning Tips',
      menu: 'Menu',
      menuAria: 'Navigation menu',
      back: 'AZUKITA PRO',
    },
    hero: {
      lines: ['Wedding planning on the Costa Blanca', 'Venue, vendors, decor, and program. We take care of everything.'],
      footnote: '7 years in the event industry and attention to every single couple',
      cta: 'Get a wedding estimate',
    },
    services: {
      title: 'Services of the Wedding Agency',
      descr: [
        "We will bring your dream wedding in Spain to life — from the first call to the last dance: we'll find the location, assemble the team, and think through every detail",
      ],
      items: [
        {
          title: 'Venue Selection',
          text: ['We will find that very special place where you instantly feel: "This is ours." We will listen to your dreams and carefully fit them into your budget.'],
        },
        {
          title: 'Wedding Day Coordination',
          text: ['On your wedding day, you just enjoy being happy while we take care of everything else. We ensure every vendor and every minute are right where they need to be.'],
        },
        {
          title: 'Music & MC',
          text: ["We'll pick the music and program that will warm your guests' hearts and give your celebration its own special rhythm. From the heart, never standard or templated."],
        },
        {
          title: 'Decor & Styling',
          text: ["We will turn your story into atmosphere: flowers, lighting, and details that tell your story without words and stay in your guests' memories."],
        },
        {
          title: 'Photo & Video',
          text: ['We will assemble a team that captures the real moments: tears of joy, laughter, glances. So you can return to this day again and again.'],
        },
        {
          title: 'Event Organization',
          text: [
            "We will plan and connect all details of the celebration so you don't have to worry about a thing and can live every moment with an open heart.",
            'Our planning fee is 10% of the wedding budget.',
          ],
        },
      ],
    },
    founder: {
      name: 'Anna Verbytskaia',
      role: ['Organizer, Team Lead, and Founder of Azukita Wedding'],
      text: 'A wedding planner is someone who takes care of all organizational matters, controls the timeline, and makes all necessary calls. Our professional will be available 24/7 to answer any questions that arise.',
      imgAlt: 'Anna Verbytskaia, founder of Azukita Wedding',
    },
    why: {
      title: 'WHY CHOOSE US',
      items: [
        {
          title: 'We know Spanish weddings from the inside',
          text: [
            'We will explain in advance how banquets work in Spain, what the rules are for alcohol and food at outdoor venues, and what you can bring yourself. No surprises on your wedding day.',
          ],
        },
        {
          title: 'Venues tailored to your request',
          text: [
            'Mountain villas, fincas, seaside restaurants, and more. We will select what fits your guest count and budget, and at several venues, you can bring your own catering.',
          ],
        },
        {
          title: 'Professional support',
          text: ['We will be by your side at every stage of wedding planning, from choosing vendors to wedding day coordination.'],
        },
      ],
    },
    gallery: {
      aria: 'Photos from our weddings',
      prev: 'Previous slide',
      next: 'Next slide',
      slide: 'Slide',
      photo: (i, total) => `Photo ${i} of ${total}`,
    },
    form: {
      title: 'Leave a request for a consultation',
      name: 'Name',
      phone: 'Telephone',
      submit: 'Book a Free Consultation',
      sending: 'Sending…',
      success: 'Thank you! Your request has been sent, Anna will contact you shortly.',
      invalid: 'Please enter your name and phone number.',
      failed: 'Could not send the request. Please try again or message us on WhatsApp.',
      whatsapp: 'Message us on WhatsApp',
      whatsappText: "Hello! I'd like to know more about planning a wedding in Spain (AZUKITA Wedding).",
      consent: 'By clicking the button, you give your consent to the processing of personal data and agree to the privacy policy.',
      eventType: 'Свадьба (AZUKITA Wedding, EN)',
      city: 'Испания, Коста Бланка',
    },
    faq: {
      title: 'FAQ',
      q: 'Q:',
      a: 'A:',
      items: [
        {
          q: 'Can we organize a wedding in Spain remotely?',
          a: ['Yes. Many couples choose the venue and vendors online, while our local organizer checks everything in person and manages the preparation.'],
        },
        {
          q: 'How far in advance should we start planning?',
          a: [
            'Usually 6–12 months in advance, especially if the wedding is during peak season. For intimate formats, 3–4 months is sometimes enough. We have even pulled one together in a month on short notice.',
          ],
        },
        {
          q: 'Can we bring our own catering?',
          a: [
            "At some venues yes, for example at our finca. But not everywhere: many venues work only with their own catering and don't allow outside companies. Conditions depend on the specific location.",
          ],
        },
      ],
    },
    footer: { rights: 'All photos, texts and videos belong to their owners and are used for demonstration.' },
    html: [
      ['aria-label="Слайды"', 'aria-label="Slides"'],
      ['aria-label="Предыдущий слайд"', 'aria-label="Previous slide"'],
      ['aria-label="Следующий слайд"', 'aria-label="Next slide"'],
      ['aria-label="Слайд ', 'aria-label="Slide '],
      ['>Наши локации<', '>Our Locations<'],
      ['Места, где рождаются <em>лучшие моменты</em>', 'Places where <em>the finest moments</em> come to life'],
      [
        'Это только три примера. <br>Мы работаем со многими площадками в Испании и подберём ту, которая подойдёт именно вам, по числу гостей, бюджету и формату свадьбы.',
        'These are just three examples. <br>We partner with many venues across Spain and will find the one that fits you best — by guest count, budget, and wedding style.',
      ],
      ['Тишина гор и ваши самые близкие', 'Mountain quiet with your nearest and dearest'],
      [
        'Вилла на 35 спальных мест с двумя бассейнами. Ужин под открытым небом с видом на горы и второй день свадьбы, когда никто никуда не торопится.',
        'A villa that sleeps 35 with two pools. Dinner under open sky overlooking the mountains, and a relaxed second day of celebration when no one is in a hurry.',
      ],
      ['>до 50 гостей<', '>up to 50 guests<'],
      ['>до 100 гостей<', '>up to 100 guests<'],
      ['>до 80 гостей<', '>up to 80 guests<'],
      ['>круглый год<', '>year-round<'],
      ['>бассейн<', '>pool<'],
      ['>кейтеринг<', '>catering<'],
      ['>банкет<', '>banquet<'],
      ['Финка, где всё можно собрать под себя', 'A finca tailored entirely to your vision'],
      [
        'Финка с двумя зонами для выездной церемонии: выберете ту, где вам хочется сказать «да». Уютная велком-зона встретит гостей, а банкетный зал на 100 человек с профессиональным светом превратит вечер в настоящее шоу. Можно приехать со своим кейтерингом и собрать меню так, как мечтали.',
        'A finca with two outdoor ceremony areas — choose the one that feels right for your "I do." A welcoming lounge greets your guests, and a 100-seat banquet hall with professional lighting turns the evening into a true show. Bring your own catering and craft the menu exactly as you\'ve imagined.',
      ],
      ['Свадебный ужин у самого моря', 'A wedding dinner right by the sea'],
      [
        'Свадьба со вкусом Испании. Средиземноморская кухня, свечи,бокалы вина, живая атмосфера иужин, который плавно переходит в ночь.',
        'A wedding with the spirit of Spain. Mediterranean cuisine, candlelight, glasses of wine, a warm, lively atmosphere, and a dinner that drifts seamlessly into the night.',
      ],
      [' Подробнее ', ' Learn more '],
      ['Свадьба вашей мечты в&nbsp;Испании', 'Your dream wedding in&nbsp;Spain'],
      [
        'Профессиональная организация торжеств: от концепции и подбора площадки до полной координации свадебного дня.',
        'Professional event planning: from concept and venue selection to full day-of coordination.',
      ],
      ['Альпийский пейзаж', 'Alpine landscape'],
      ['Горное озеро с хижиной', 'Mountain lake with a cabin'],
      ['Заснеженные вершины', 'Snow-capped peaks'],
      ['Исторический европейский город', 'Historic European town'],
      ['Улочки старого города', 'Old town streets'],
      ['"Локации"', '"Venues"'],
      ['>Обсудить свадьбу<', '>Discuss your wedding<'],
    ],
  },

  ua: {
    meta: {
      title: 'Весільне агентство на Коста-Бланці | AZUKITA Wedding — Організація весіль в Іспанії',
      description:
        'Організація весіль під ключ на Коста-Бланці (Аліканте, Бенідорм, Торревʼєха, Алтея). Весільне агентство AZUKITA: локації біля моря, декор, фото та організація вашого ідеального весілля в Іспанії.',
    },
    nav: {
      about: 'Про нас',
      venues: 'Весільні локації',
      tips: 'Поради з організації',
      menu: 'Меню',
      menuAria: 'Навігаційне меню',
      back: 'AZUKITA PRO',
    },
    hero: {
      lines: ['Організація весіль на Коста-Бланці', 'Локація, підрядники, декор та програма. Усе беремо на себе.'],
      footnote: '7 років в івент-сфері та увага до кожної пари',
      cta: 'Отримати розрахунок весілля',
    },
    services: {
      title: 'Послуги весільного агентства',
      descr: [
        'Створимо ваше весілля в Іспанії від першого «давайте почнемо» до останнього танцю: знайдемо місце, зберемо команду, продумаємо кожну деталь.',
      ],
      items: [
        {
          title: 'Підбір локації',
          text: ['Знайдемо те саме місце, де ви одразу відчуєте: «Це наше». Почуємо ваші мрії та дбайливо впишемо їх у бюджет.'],
        },
        {
          title: 'Координація весільного дня',
          text: ['У день весілля ви просто щасливі, а все інше ми беремо на себе. Стежимо, щоб кожен підрядник і кожна хвилина були на своєму місці.'],
        },
        {
          title: 'Музика та Ведучий',
          text: ['Підберемо музику та програму, які зігріють гостей і подарують вашому святу свій особливий ритм. З душею, а не за шаблоном.'],
        },
        {
          title: 'Декор та оформлення',
          text: ["Перетворимо вашу історію на атмосферу: квіти, світло та деталі, які розкажуть про вас без слів і залишаться в пам'яті гостей."],
        },
        {
          title: 'Фото та відео',
          text: ['Зберемо команду, яка спіймає справжнє: сльози щастя, сміх, погляди. Щоб ви могли повернутися в цей день знову і знову.'],
        },
        {
          title: 'Організація заходів',
          text: [
            'Продумаємо та з’єднаємо всі деталі торжества, щоб ви ні про що не турбувалися й проживали кожен момент із відкритим серцем.',
            'Вартість послуги організації 10% від бюджету',
          ],
        },
      ],
    },
    founder: {
      name: 'Анна Вербицька',
      role: ['Організаторка, керівниця команди', 'та засновниця агентства Azukita Wedding'],
      text: "Організатор весіль — людина, яка подбає про всі питання організації, проконтролює час і зробить усі необхідні дзвінки. Наш професіонал буде на зв'язку 24 години на добу та відповідатиме на всі виникаючі питання.",
      imgAlt: 'Анна Вербицька, засновниця Azukita Wedding',
    },
    why: {
      title: 'ЧОМУ ОБИРАЮТЬ НАС',
      items: [
        {
          title: 'Знаємо іспанські весілля зсередини',
          text: [
            'Пояснимо заздалегідь, як проходить банкет в Іспанії, що з алкоголем та їжею на відкритому майданчику і що можна привезти своє. Жодних сюрпризів у день весілля.',
          ],
        },
        {
          title: 'Локації під ваш запит',
          text: [
            'Гірська вілла, фінка, ресторан біля моря та інші місця. Підберемо те, що підходить за кількістю гостей і бюджетом, а на низці майданчиків можна зі своїм кейтерингом.',
          ],
        },
        {
          title: 'Професійний супровід',
          text: ['Ми будемо поруч на кожному етапі організації весілля: від вибору підрядників до координації весільного дня.'],
        },
      ],
    },
    gallery: {
      aria: 'Фотографії наших весіль',
      prev: 'Попередній слайд',
      next: 'Наступний слайд',
      slide: 'Слайд',
      photo: (i, total) => `Фото ${i} з ${total}`,
    },
    form: {
      title: 'Залиште заявку на консультацію',
      name: 'Вас звати',
      phone: 'Ваш телефон',
      submit: 'Відправити',
      sending: 'Надсилаємо…',
      success: 'Дякуємо! Заявку надіслано, Анна зв’яжеться з вами найближчим часом.',
      invalid: 'Вкажіть імʼя та телефон.',
      failed: 'Не вдалося надіслати заявку. Спробуйте ще раз або напишіть нам у WhatsApp.',
      whatsapp: 'Написати у WhatsApp',
      whatsappText: 'Вітаю! Хочу дізнатися про організацію весілля в Іспанії (AZUKITA Wedding).',
      consent: 'Натискаючи на кнопку, ви надаєте згоду на обробку персональних даних та погоджуєтеся з політикою конфіденційності.',
      eventType: 'Свадьба (AZUKITA Wedding, UA)',
      city: 'Испания, Коста Бланка',
    },
    faq: {
      title: 'Часті запитання',
      q: 'Питання:',
      a: 'Відповідь:',
      items: [
        {
          q: 'Чи можна організувати весілля в Іспанії віддалено?',
          a: ['Так. Багато пар обирають локацію та підрядників онлайн, а організатор на місці перевіряє все особисто та веде підготовку.'],
        },
        {
          q: 'За скільки часу потрібно починати підготовку?',
          a: [
            'Зазвичай за 6–12 місяців, особливо якщо весілля у високий сезон. Для камерного формату іноді вистачає 3–4 місяців.',
            'Нам вдавалося організувати все і за 1 місяць у терміновому порядку.',
          ],
        },
        {
          q: 'Чи можна привезти свій кейтеринг?',
          a: [
            'На деяких локаціях так, наприклад на нашій фінці. Але далеко не всюди: багато майданчиків працюють тільки зі своїм кейтерингом і більше нікого не пускають. Умови залежать від конкретного місця.',
          ],
        },
      ],
    },
    footer: { rights: 'Усі фотографії, тексти та відеоматеріали належать їхнім власникам і використані для демонстрації.' },
    html: [
      ['aria-label="Слайды"', 'aria-label="Слайди"'],
      ['aria-label="Предыдущий слайд"', 'aria-label="Попередній слайд"'],
      ['aria-label="Следующий слайд"', 'aria-label="Наступний слайд"'],
      ['>Наши локации<', '>Наші локації<'],
      ['Места, где рождаются <em>лучшие моменты</em>', 'Місця, де народжуються <em>найкращі моменти</em>'],
      [
        'Это только три примера. <br>Мы работаем со многими площадками в Испании и подберём ту, которая подойдёт именно вам, по числу гостей, бюджету и формату свадьбы.',
        'Це лише три приклади. <br>Ми працюємо з багатьма майданчиками в Іспанії та підберемо той, який підійде саме вам, за кількістю гостей, бюджетом і форматом весілля.',
      ],
      ['</span> Villa<', '</span> Вілла<'],
      ['</span> Finca<', '</span> Фінка<'],
      ['</span> Restaurant<', '</span> Ресторан<'],
      ['Тишина гор и ваши самые близкие', 'Тиша гір і ваші найближчі'],
      [
        'Вилла на 35 спальных мест с двумя бассейнами. Ужин под открытым небом с видом на горы и второй день свадьбы, когда никто никуда не торопится.',
        'Вілла на 35 спальних місць із двома басейнами. Вечеря під відкритим небом із видом на гори й другий день весілля, коли нікуди не поспішають.',
      ],
      ['>круглый год<', '>цілий рік<'],
      ['>бассейн<', '>басейн<'],
      ['Финка, где всё можно собрать под себя', 'Фінка, де все можна зібрати під себе'],
      [
        'Финка с двумя зонами для выездной церемонии: выберете ту, где вам хочется сказать «да». Уютная велком-зона встретит гостей, а банкетный зал на 100 человек с профессиональным светом превратит вечер в настоящее шоу. Можно приехать со своим кейтерингом и собрать меню так, как мечтали.',
        'Фінка з двома зонами для виїзної церемонії: оберіть ту, де вам хочеться сказати «так». Затишна велком-зона зустріне гостей, а банкетна зала на 100 осіб із професійним світлом перетворить вечір на справжнє шоу. Можна приїхати зі своїм кейтерингом і зібрати меню так, як мріяли.',
      ],
      ['Свадебный ужин у самого моря', 'Весільна вечеря біля самого моря'],
      [
        'Свадьба со вкусом Испании. Средиземноморская кухня, свечи,бокалы вина, живая атмосфера иужин, который плавно переходит в ночь.',
        'Весілля зі смаком Іспанії. Середземноморська кухня, свічки, келихи вина, жива атмосфера та вечеря, яка плавно переходить у ніч.',
      ],
      [' Подробнее ', ' Детальніше '],
      ['Azukita Wedding · Spain', 'Azukita Wedding · Іспанія'],
      ['Свадьба вашей мечты в&nbsp;Испании', 'Весілля вашої мрії в&nbsp;Іспанії'],
      [
        'Профессиональная организация торжеств: от концепции и подбора площадки до полной координации свадебного дня.',
        'Професійна організація свят: від концепції та підбору локації до повної координації весільного дня.',
      ],
      ['>Обсудить свадьбу<', '>Обговорити весілля<'],
    ],
  },
}

export function localizeHtml(html: string, pairs: [string, string][]): string {
  let out = html
  for (const [from, to] of pairs) out = out.split(from).join(to)
  return out
}
