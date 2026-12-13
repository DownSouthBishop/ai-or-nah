// AI or Nah? service worker: caches the app shell and fonts so the app opens offline.
// API calls (Supabase) are never cached: answers, scores and media always come live.
const VERSION = 'aon-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(['/', '/manifest.webmanifest', '/favicon.svg'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))))
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Pages: network first, cached shell when offline (the app then shows its offline state).
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/')))
    return
  }

  // Hashed build assets and fonts never change once published: cache first.
  const cacheable = (url.origin === self.location.origin && url.pathname.startsWith('/assets/'))
    || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
    || url.pathname.startsWith('/icons/')
  if (!cacheable) return

  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone()
      caches.open(VERSION).then((c) => c.put(req, copy))
    }
    return res
  })))
})
