// AtlasProyect Service Worker — Network-First para la App, Cache-First para motores EmulatorJS
const APP_CACHE = 'atlas-app-v04'
const EMU_CACHE = 'atlas-emu-cdn-v04'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(['./', './index.html', './manifest.json']).catch(() => {}))
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== APP_CACHE && k !== EMU_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)

  // 1. Archivos del motor EmulatorJS (CDN): Cache-First para permitir jugar sin internet
  if (url.hostname === 'cdn.emulatorjs.org') {
    event.respondWith(
      caches.open(EMU_CACHE).then(async (cache) => {
        const cached = await cache.match(req)
        if (cached) return cached
        const res = await fetch(req)
        if (res.ok || res.type === 'opaque') {
          cache.put(req, res.clone())
        }
        return res
      })
    )
    return
  }

  // 2. Recursos propios de la app (HTML/JS/CSS): Network-First con fallback a caché offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(APP_CACHE).then((cache) => cache.put(req, copy))
          }
          return res
        })
        .catch(() => caches.match(req))
    )
  }
})
