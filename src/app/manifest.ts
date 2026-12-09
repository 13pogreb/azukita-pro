import type { MetadataRoute } from 'next'

// Манифест приложения: с ним сайт можно установить на телефон как приложение
// (иконка на главном экране, запуск на весь экран без адресной строки).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'AZUKITA PRO — ивент-агентство на Коста-Бланке',
    short_name: 'AZUKITA',
    description:
      'Ведущие, DJ, фотографы, видеографы и артисты на Коста-Бланке и по всей Испании. Заявки, тендеры, афиша и планер в одном приложении.',
    lang: 'ru',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    categories: ['lifestyle', 'business', 'entertainment'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Кабинет', url: '/dashboard', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Тендеры', url: '/tenders', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Планер', url: '/planner', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  }
}
