/**
 * Fuentes de Cloudflare R2 / Workers y catálogos JSON preconfigurados DE FÁBRICA.
 *
 * Puedes agregar aquí uno o VARIOS Cloudflare Workers (ej: uno para Arcade/GBA y otro para PS1)
 * o definirlos en GitHub Actions con la variable VITE_DEFAULT_CATALOG_URLS (separados por coma).
 */

const HARDCODED_FACTORY_SOURCES = [
  // Descomenta y reemplaza con tu(s) Worker(s) reales para que carguen de fábrica sin pegar nada:
  // {
  //   id: 'factory-main-r2',
  //   name: 'Bóveda Principal R2',
  //   url: 'https://tu-worker-principal.workers.dev',
  //   type: 'worker',
  //   tag: 'Principal',
  //   enabled: true,
  //   isFactory: true,
  // },
  // {
  //   id: 'factory-arcade-r2',
  //   name: 'Bóveda Arcade & Extras',
  //   url: 'https://tu-worker-2.workers.dev',
  //   type: 'worker',
  //   tag: 'Extras',
  //   enabled: true,
  //   isFactory: true,
  // },
]

export function getFactorySources() {
  const fromEnvRaw =
    import.meta.env.VITE_DEFAULT_CATALOG_URLS ||
    import.meta.env.VITE_DEFAULT_CATALOG_URL ||
    ''

  const envSources = fromEnvRaw
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean)
    .map((url, idx) => ({
      id: `env-source-${idx + 1}`,
      name: idx === 0 ? 'Bóveda Principal R2' : `Bóveda R2 #${idx + 1}`,
      url,
      type: url.toLowerCase().endsWith('.json') ? 'json' : 'worker',
      tag: idx === 0 ? 'Principal' : `Servidor ${idx + 1}`,
      enabled: true,
      isFactory: true,
    }))

  // Evita duplicados por URL
  const seen = new Set()
  const combined = []
  for (const src of [...HARDCODED_FACTORY_SOURCES, ...envSources]) {
    if (!src.url || seen.has(src.url)) continue
    seen.add(src.url)
    combined.push(src)
  }
  return combined
}
