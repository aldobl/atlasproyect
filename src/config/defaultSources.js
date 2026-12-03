/**
 * Fuentes de Cloudflare R2 / Workers y catálogos JSON preconfigurados DE FÁBRICA.
 *
 * Se cargan automáticamente en el Hub apenas inicia sesión un Administrador o Jugador Aprobado.
 * También puedes agregar más Workers en tiempo real desde Panel Admin -> Fuentes R2 / JSON.
 */

const HARDCODED_FACTORY_SOURCES = [
  // Descomenta y pega tu(s) Worker(s) reales aquí si quieres que vengan fijos en el código:
  // {
  //   id: 'factory-main-r2',
  //   name: 'Bóveda Principal R2',
  //   url: 'https://tu-worker-principal.workers.dev',
  //   type: 'worker',
  //   tag: 'Principal',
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

  const seen = new Set()
  const combined = []
  for (const src of [...HARDCODED_FACTORY_SOURCES, ...envSources]) {
    if (!src.url || seen.has(src.url)) continue
    seen.add(src.url)
    combined.push(src)
  }
  return combined
}
