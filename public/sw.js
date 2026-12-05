// AtlasProyect Service Worker v0.14 — Rendimiento y Caché de Núcleos
const APP_CACHE = 'atlas-app-v14'
const EMU_CACHE = 'atlas-emu-cdn-v14'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) =>
        cache
          .addAll(['./', './index.html', './manifest.json', './icon-192.png', './logo.svg'])
          .catch(() => {})
      )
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

  // 1. Núcleos WebAssembly y assets de EmulatorJS: Cache-First permanente para arranques en 1-2s
  if (
    url.hostname === 'cdn.emulatorjs.org' ||
    url.pathname.endsWith('.wasm') ||
    url.pathname.includes('/emulatorjs/data/')
  ) {
    event.respondWith(
      caches.open(EMU_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: false })
        if (cached) return cached
        const res = await fetch(req)
        if (res.ok || res.type === 'opaque') {
          cache.put(req, res.clone()).catch(() => {})
        }
        return res
      })
    )
    return
  }

  // 2. Recursos propios de la app: Network-First con fallback a caché
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(APP_CACHE).then((cache) => cache.put(req, copy).catch(() => {}))
          }
          return res
        })
        .catch(() => caches.match(req))
    )
  }
})
