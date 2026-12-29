// Правовые страницы на испанском и английском. Перевод src/app/info/*: меняете русский текст — поправьте и здесь.
// Ссылки в тексте пишутся как [текст](адрес), строка с «- » в начале — пункт списка.
import { BUSINESS } from '@/lib/business'
import { VAT_RATE } from '@/lib/digitalShop'
import { LEGAL_PATHS, type IntlLang, type LegalKey } from './core'

export type LegalText = {
  title: string
  description: string
  label: string
  intro?: string
  updated: string
  sections: { title: string; text: string[]; details?: [string, string, string?][] }[]
}

const B = BUSINESS
const mail = `[${B.email}](mailto:${B.email})`
const seller = `${B.legalName}, NIF ${B.taxId}, ${B.address}`
const es = (key: LegalKey) => LEGAL_PATHS[key].es
const en = (key: LegalKey) => LEGAL_PATHS[key].en
const details = (l: { owner: string; trade: string; address: string; phone: string }): [string, string, string?][] => [
  [l.owner, B.legalName],
  [l.trade, B.tradeName],
  ['NIF', B.taxId],
  [l.address, B.address],
  ['Email', B.email, `mailto:${B.email}`],
  [l.phone, B.phone, `tel:${B.phone.replace(/[^+0-9]/g, '')}`],
]

export const LEGAL_UI: Record<IntlLang, { updated: string; nav: string }> = {
  es: { updated: 'Actualizado', nav: 'Información legal' },
  en: { updated: 'Updated', nav: 'Legal information' },
}

export const LEGAL: Record<IntlLang, Record<LegalKey, LegalText>> = {
  es: {
    contacts: {
      title: 'Aviso legal',
      label: 'Aviso legal',
      description: 'Titular del sitio web AZUKITA PRO, datos del vendedor de AZUKITA Digital, contacto y condiciones de uso del sitio.',
      updated: '10/12/2026',
      intro:
        'En cumplimiento del artículo 10 de la Ley 34/2002, de servicios de la sociedad de la información y de comercio electrónico (LSSI-CE), el titular del sitio web facilita los siguientes datos. Esta misma persona vende los productos digitales de AZUKITA Digital: cobra los pagos, emite los recibos y responde de las devoluciones.',
      sections: [
        {
          title: 'Titular del sitio web y vendedor',
          text: [],
          details: details({ owner: 'Vendedor', trade: 'Nombre comercial', address: 'Dirección', phone: 'Teléfono y WhatsApp' }),
        },
        {
          title: 'Cómo contactar con nosotros',
          text: [`Escríbenos por email o WhatsApp. Respondemos en un plazo de ${B.replyHours} horas en días laborables. Si tu consulta es sobre un pedido, indica el nombre del producto y el email con el que pagaste.`],
        },
        {
          title: 'Qué ofrece el sitio web',
          text: ['AZUKITA PRO ayuda a organizar eventos en la Costa Blanca: agencia, catálogo de profesionales independientes, agenda de eventos, formación y la tienda de productos digitales AZUKITA Digital. Los profesionales del catálogo trabajan por cuenta propia y responden de sus servicios; el contrato del servicio se celebra directamente con ellos. Más información en las [reglas del servicio (en ruso)](/rules).'],
        },
        {
          title: 'Propiedad intelectual',
          text: ['Los textos, el diseño, el logotipo de AZUKITA PRO y los productos digitales pertenecen al titular del sitio web o se utilizan con permiso de sus autores. No se pueden copiar ni distribuir sin consentimiento por escrito. Las fotos y descripciones de los perfiles las publican los propios profesionales, que responden de ellas.'],
        },
        {
          title: 'Reclamaciones',
          text: [`Si algo ha ido mal, escríbenos primero a ${mail}: normalmente todo se resuelve en uno o dos días. Si lo solicitas, te facilitamos la hoja de reclamaciones oficial. También puedes acudir a los servicios de protección al consumidor de tu lugar de residencia.`],
        },
        {
          title: 'Ley aplicable',
          text: ['El funcionamiento del sitio web y las compras se rigen por la ley española. Si compras como consumidor, los litigios se resuelven ante los tribunales de tu domicilio y conservas todos los derechos que te reconoce la ley de tu país.'],
        },
      ],
    },
    delivery: {
      title: 'Pago y entrega',
      label: 'Pago y entrega',
      description: 'Cómo pagar y recibir los productos digitales de AZUKITA Digital: pago con tarjeta a través de Stripe, entrega inmediata mediante un enlace, 0 € de gastos de envío.',
      updated: '10/12/2026',
      intro: 'Condiciones de los productos digitales de la sección AZUKITA Digital: programas para Windows, sistemas de quiz, juegos musicales interactivos y guiones.',
      sections: [
        {
          title: 'Qué compras',
          text: ['Un producto digital: archivos para descargar (programa, carpeta con materiales e instrucciones). No se envía ningún soporte físico. En la página de cada producto se indica qué incluye y qué requisitos de sistema tiene.'],
        },
        {
          title: 'Precio',
          text: [`El precio que aparece en la página del producto es el precio final, con el IVA del ${VAT_RATE} % incluido. La entrega cuesta 0 €. No hay otros pagos ni suscripciones. En la página de pago de Stripe verás el mismo importe.`],
        },
        {
          title: 'Pago',
          text: ['Pulsa «Купить» (Comprar) en la página del producto. Se abrirá la página de pago segura de Stripe: tarjeta bancaria, Apple Pay o Google Pay. No hace falta registrarse en el sitio web. No vemos ni guardamos los datos de tu tarjeta.'],
        },
        {
          title: 'Entrega',
          text: [
            'Justo después del pago se abrirá una página con el enlace de descarga. Normalmente tarda unos segundos. Guarda esa página en favoritos: el enlace seguirá funcionando más adelante.',
            `Si has iniciado sesión en tu cuenta, la compra también quedará guardada en la sección «Мои покупки» (Mis compras). Si pierdes el enlace o no se abre, escríbenos a ${mail} y te lo enviaremos por email en un plazo de ${B.replyHours} horas.`,
          ],
        },
        {
          title: 'Dónde está disponible',
          text: ['Los productos digitales están disponibles para compradores de España y de otros países. La entrega es siempre electrónica y gratuita.'],
        },
        { title: 'Devoluciones', text: [`Las condiciones de devolución se explican en la página [Devoluciones](${es('refund')}).`] },
      ],
    },
    refund: {
      title: 'Devoluciones',
      label: 'Devoluciones',
      description: 'Cuándo puedes recuperar el dinero de un producto digital de AZUKITA Digital y cómo solicitarlo.',
      updated: '10/12/2026',
      intro: 'Condiciones de devolución de los productos digitales de AZUKITA Digital. No limitan los derechos que te reconoce la ley española y de la UE.',
      sections: [
        {
          title: 'El producto no funciona o no se corresponde con la descripción',
          text: ['Si el programa no se inicia en un ordenador que cumple los requisitos de sistema, los archivos están dañados o el producto no se corresponde con la descripción, escríbenos en los 14 días siguientes a la compra. Primero te ayudaremos a configurarlo todo. Si no es posible solucionarlo, te devolveremos el importe completo, IVA incluido.'],
        },
        {
          title: 'Has cambiado de opinión',
          text: ['El acceso al producto digital se abre justo después del pago. Antes de pagar, lo aceptas de forma expresa y confirmas que pierdes el derecho de desistimiento de 14 días (art. 103 m) del Real Decreto Legislativo 1/2007). Por eso no se puede devolver el dinero solo porque el producto ya no te haga falta. La devolución por fallos, descrita arriba, se aplica siempre. Si dudas de si el producto es adecuado para ti, escríbenos antes de comprar: te aconsejaremos y te enseñaremos cómo funciona.'],
        },
        {
          title: 'Cómo solicitar una devolución',
          text: [`Escríbenos a ${mail} o por WhatsApp al ${B.phone}. Indica el nombre del producto, el email con el que pagaste y el motivo. Respondemos en un plazo de ${B.replyHours} horas. Devolvemos el dinero a la misma tarjeta a través de Stripe en los 14 días siguientes a la aprobación. Normalmente llega en 5–10 días laborables; el plazo depende del banco. No tienes que enviar nada y la devolución es gratuita.`],
        },
      ],
    },
    terms: {
      title: 'Condiciones de venta',
      label: 'Condiciones de venta',
      description: 'Condiciones de compra y licencia de uso de los productos digitales de AZUKITA Digital.',
      updated: '10/12/2026',
      sections: [
        {
          title: '1. Vendedor',
          text: [`Los productos digitales de la sección AZUKITA Digital los vende ${seller} ([datos y contacto](${es('contacts')})). Los demás profesionales del sitio web AZUKITA PRO no venden estos productos.`],
        },
        {
          title: '2. Producto y licencia',
          text: ['Compras una copia digital del producto y una licencia indefinida para uso personal y profesional: puedes utilizarlo en tus propios eventos. No está permitido revender los archivos, publicarlos en abierto ni cederlos a terceros. El contenido del producto y los requisitos de sistema se indican en su página.'],
        },
        {
          title: '3. Precio y pago',
          text: [`Los precios se indican en euros, con el IVA del ${VAT_RATE} % incluido. Es un pago único, con tarjeta a través de Stripe. No hay suscripciones ni pagos ocultos. El contrato se celebra en el momento en que el pago se completa correctamente.`],
        },
        { title: '4. Entrega', text: [`La entrega es electrónica, inmediata y gratuita. Más información en la página [Pago y entrega](${es('delivery')}).`] },
        {
          title: '5. Derecho de desistimiento y devoluciones',
          text: [`El procedimiento se explica en la página [Devoluciones](${es('refund')}). Conservas tus derechos legales sobre la conformidad del producto (garantía legal de conformidad).`],
        },
        {
          title: '6. Litigios',
          text: ['Escríbenos primero: intentaremos resolverlo rápido. Se aplica la ley española. Como consumidor, también puedes acudir a los servicios de protección al consumidor de tu lugar de residencia.'],
        },
      ],
    },
    privacy: {
      title: 'Política de privacidad',
      label: 'Privacidad',
      description: 'Qué datos recoge AZUKITA PRO, para qué y cómo puedes gestionarlos.',
      updated: '29/12/2026',
      sections: [
        { title: 'Responsable de los datos', text: [`${seller}. Email: ${mail}.`] },
        {
          title: 'Qué datos recibimos',
          text: [
            '- Al registrarte: nombre, email, teléfono y los datos del perfil que introduces tú.',
            '- Al enviar una solicitud para tu evento: nombre, teléfono, WhatsApp o email, tipo de evento, fecha y ciudad, si las indicas, y el profesional por el que preguntas. No hace falta registrarse. Si has iniciado sesión, la solicitud se vincula a tu cuenta.',
            '- Al comprar: el email y el país del pagador, que nos facilita Stripe. Los datos de la tarjeta los trata únicamente Stripe; nosotros no los vemos.',
            '- Estadísticas de visitas (Google Analytics) mediante cookies, solo si has pulsado «Aceptar» en el aviso de cookies. Si cambias de opinión, borra los datos del sitio web en tu navegador y el aviso volverá a aparecer.',
          ],
        },
        {
          title: 'Para qué',
          text: ['Para responder a tu solicitud y preparar una propuesta, tramitar el pedido y darte el enlace de descarga, llevar la contabilidad de ventas e impuestos, responder a tus preguntas y mejorar el sitio web. Los datos de las compras se conservan durante el tiempo que exige la legislación fiscal española.'],
        },
        {
          title: 'A quién los comunicamos',
          text: ['Stripe (pagos), Supabase (almacenamiento de los datos del sitio web, UE), Vercel (alojamiento), Google (estadísticas) y Telegram (aviso que recibimos cuando llega una solicitud). No vendemos tus datos.'],
        },
        {
          title: 'Tus derechos',
          text: [`Puedes solicitar una copia de tus datos, su rectificación o su supresión, y también retirar tu consentimiento. Escríbenos a ${mail}. También tienes derecho a presentar una reclamación ante la Agencia Española de Protección de Datos ([aepd.es](https://www.aepd.es)).`],
        },
      ],
    },
  },
  en: {
    contacts: {
      title: 'Legal notice',
      label: 'Legal notice',
      description: 'Owner of the AZUKITA PRO website, details of the AZUKITA Digital seller, contact information and rules for using the site.',
      updated: '10 December 2026',
      intro:
        'Under Article 10 of the Spanish law on information society services and e-commerce (Ley 34/2002, LSSI-CE), the owner of this website provides the following details. The same person sells the AZUKITA Digital products: takes payments, issues receipts and is responsible for refunds.',
      sections: [
        {
          title: 'Website owner and seller',
          text: [],
          details: details({ owner: 'Seller', trade: 'Trading name', address: 'Address', phone: 'Phone and WhatsApp' }),
        },
        {
          title: 'How to contact us',
          text: [`Write to us by email or WhatsApp. We reply within ${B.replyHours} hours on working days. If you are asking about an order, please give the product name and the email address you paid with.`],
        },
        {
          title: 'What this website does',
          text: ['AZUKITA PRO helps people plan celebrations on the Costa Blanca: an agency, a catalogue of independent professionals, an events listing, courses and the AZUKITA Digital shop for digital products. The professionals in the catalogue are self-employed and are responsible for their own services; the contract for a service is made directly with them. You can read more in the [service rules (in Russian)](/rules).'],
        },
        {
          title: 'Intellectual property',
          text: ['The texts, design, AZUKITA PRO logo and digital products belong to the website owner or are used with their authors’ permission. They may not be copied or distributed without written consent. Photos and descriptions in the profiles are published by the professionals themselves, who are responsible for them.'],
        },
        {
          title: 'Complaints',
          text: [`If something has gone wrong, please write to us first at ${mail}: most issues are resolved within a day or two. On request we will provide the official Spanish complaint form (hoja de reclamaciones). You can also contact the consumer protection service where you live.`],
        },
        {
          title: 'Governing law',
          text: ['Spanish law applies to this website and to purchases made on it. If you are buying as a consumer, disputes are heard by the courts where you live, and you keep all the rights given to you by the law of your country.'],
        },
      ],
    },
    delivery: {
      title: 'Payment and delivery',
      label: 'Payment and delivery',
      description: 'How to pay for and receive AZUKITA Digital products: card payment through Stripe, instant delivery by link, €0 delivery cost.',
      updated: '10 December 2026',
      intro: 'Terms for the digital products in the AZUKITA Digital section: Windows programs, quiz systems, interactive music games and event scripts.',
      sections: [
        {
          title: 'What you are buying',
          text: ['A digital product: files to download (a program, a folder of materials and instructions). Nothing physical is sent. Each product page says what is included and what the system requirements are.'],
        },
        {
          title: 'Price',
          text: [`The price on the product page is final and already includes ${VAT_RATE}% Spanish VAT (IVA). Delivery costs €0. There are no other payments or subscriptions. You will see the same amount on the Stripe payment page.`],
        },
        {
          title: 'Payment',
          text: ['Press “Купить” (Buy) on the product page. A secure Stripe payment page will open, where you can pay by bank card, Apple Pay or Google Pay. You do not need to sign up on the website. We do not see or store your card details.'],
        },
        {
          title: 'Delivery',
          text: [
            'A page with the download link opens straight after payment, usually within a few seconds. Bookmark that page: the link will keep working later.',
            `If you are signed in to your account, the purchase is also saved under “Мои покупки” (My purchases). If you lose the link or it does not open, write to us at ${mail} and we will email it to you within ${B.replyHours} hours.`,
          ],
        },
        {
          title: 'Where it is available',
          text: ['Digital products are available to buyers in Spain and other countries. Delivery is always electronic and free.'],
        },
        { title: 'Refunds', text: [`The refund terms are on the [Refunds](${en('refund')}) page.`] },
      ],
    },
    refund: {
      title: 'Refunds',
      label: 'Refunds',
      description: 'When you can get your money back for an AZUKITA Digital product and how to ask for a refund.',
      updated: '10 December 2026',
      intro: 'Refund terms for AZUKITA Digital products. They do not limit your rights under Spanish and EU law.',
      sections: [
        {
          title: 'The product does not work or does not match its description',
          text: ['If the program does not start on a computer that meets the system requirements, the files are damaged or the product does not match its description, write to us within 14 days of purchase. We will first help you set everything up. If the problem cannot be fixed, we will refund the full amount, including VAT.'],
        },
        {
          title: 'You have changed your mind',
          text: ['Access to a digital product opens straight after payment. Before paying, you separately agree to this and confirm that you lose the 14-day right of withdrawal (Article 103(m) of Real Decreto Legislativo 1/2007). This means we cannot refund a product simply because you no longer need it. The refund for faults described above always applies. If you are not sure whether a product suits you, write to us before buying: we will advise you and show you how it works.'],
        },
        {
          title: 'How to ask for a refund',
          text: [`Write to us at ${mail} or on WhatsApp at ${B.phone}. Give the product name, the email address you paid with and the reason. We reply within ${B.replyHours} hours. We refund the money to the same card through Stripe within 14 days of approval. It usually arrives in 5–10 working days, depending on your bank. You do not need to send anything back, and the refund is free of charge.`],
        },
      ],
    },
    terms: {
      title: 'Terms of sale',
      label: 'Terms of sale',
      description: 'Terms of purchase and licence for using AZUKITA Digital products.',
      updated: '10 December 2026',
      sections: [
        {
          title: '1. Seller',
          text: [`The digital products in the AZUKITA Digital section are sold by ${seller} ([details and contacts](${en('contacts')})). Other professionals on the AZUKITA PRO website do not sell these products.`],
        },
        {
          title: '2. Product and licence',
          text: ['You are buying a digital copy of the product and a perpetual licence for personal and professional use: you may use it to run your own events. You may not resell the files, make them publicly available or pass them on to third parties. The contents and system requirements are listed on the product page.'],
        },
        {
          title: '3. Price and payment',
          text: [`Prices are in euros and include ${VAT_RATE}% Spanish VAT (IVA). It is a one-off payment by card through Stripe. There are no subscriptions or hidden charges. The contract is made at the moment the payment succeeds.`],
        },
        { title: '4. Delivery', text: [`Delivery is electronic, instant and free. Read more on the [Payment and delivery](${en('delivery')}) page.`] },
        {
          title: '5. Right of withdrawal and refunds',
          text: [`The procedure is described on the [Refunds](${en('refund')}) page. Your statutory rights to goods that conform to the contract (legal guarantee of conformity) are not affected.`],
        },
        {
          title: '6. Disputes',
          text: ['Please write to us first: we will try to settle the matter quickly. Spanish law applies. Consumers may also contact the consumer protection service where they live.'],
        },
      ],
    },
    privacy: {
      title: 'Privacy policy',
      label: 'Privacy',
      description: 'What data AZUKITA PRO collects, why, and how you can manage it.',
      updated: '29 December 2026',
      sections: [
        { title: 'Who is responsible for your data', text: [`${seller}. Email: ${mail}.`] },
        {
          title: 'What data we receive',
          text: [
            '- When you sign up: your name, email, phone number and the profile details you enter yourself.',
            '- When you send an event enquiry: your name, phone number, WhatsApp or email, the type of event, the date and city if you give them, and the professional you are asking about. You do not need to sign up. If you are signed in, the enquiry is linked to your account.',
            '- When you buy: the payer’s email and country, provided by Stripe. Card details are processed only by Stripe; we do not see them.',
            '- Visitor statistics (Google Analytics) through cookies, only if you pressed “Accept” in the cookie notice. If you change your mind, clear the site data in your browser and the notice will appear again.',
          ],
        },
        {
          title: 'Why we need it',
          text: ['To reply to your enquiry and prepare a proposal, fulfil your order and give you the download link, keep sales and tax records, answer your questions and improve the website. Purchase data is kept for as long as Spanish tax law requires.'],
        },
        {
          title: 'Who we share it with',
          text: ['Stripe (payments), Supabase (website data storage, EU), Vercel (hosting), Google (statistics) and Telegram (the alert we get when an enquiry arrives). We do not sell your data.'],
        },
        {
          title: 'Your rights',
          text: [`You can ask for a copy of your data, or for it to be corrected or deleted, and you can withdraw your consent. Write to us at ${mail}. You also have the right to complain to the Spanish data protection authority, Agencia Española de Protección de Datos ([aepd.es](https://www.aepd.es)).`],
        },
      ],
    },
  },
}
