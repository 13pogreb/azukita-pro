// Service worker AZUKITA.
// Что делает:
// 1. Хранит на телефоне только статические файлы сборки (/_next/static, иконки),
//    чтобы приложение открывалось быстрее.
// 2. Страницы всегда берёт из сети: кабинет, чат и заявки у каждого свои,
//    их нельзя показывать из кэша. Если сети нет, показывает /offline.html.
// 3. Запросы к Supabase, API и оплате не трогает вообще.
// 4. Принимает push-уведомления (понадобятся, когда подключим рассылку).

const VERSION = 'v2'
const STATIC_CACHE = `azukita-static-${VERSION}`
const OFFLINE_URL = '/offline.html'
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('azukita-') && k !== STATIC_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

function isStaticAsset(url) {
  return url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Страницы: только сеть, без сети — офлайн-страница
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)))
    return
  }

  // Файлы сборки неизменяемы (в имени есть хэш), их можно отдавать из кэша
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(STATIC_CACHE).then((cache) => cache.put(req, copy))
            }
            return res
          })
      )
    )
  }
})

self.addEventListener('push', (event) => {
  if (!event.data) return
  let data = {}
  try {
    data = event.data.json()
  } catch {
    data = { title: 'AZUKITA', body: event.data.text() }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'AZUKITA', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: data.url || '/dashboard' },
      tag: data.tag,
      renotify: Boolean(data.tag),
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      // Уже открытое окно AZUKITA переводим на нужную страницу, иначе открываем новое
      for (const client of list) {
        if (client.url === target && 'focus' in client) return client.focus()
      }
      const open = list.find((c) => 'navigate' in c)
      if (open) return open.navigate(target).then((c) => (c || open).focus())
      return self.clients.openWindow(target)
    })
  )
})
