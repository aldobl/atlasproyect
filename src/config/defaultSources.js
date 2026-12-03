const HARDCODED_FACTORY_SOURCES = [
  // Ejemplo (descomenta y reemplaza con tus URLs reales):
  // {
  //   id: 'atlas-r2-main',
  //   name: 'Bóveda Principal R2',
  //   url: 'https://tu-worker-1.workers.dev',
  //   type: 'worker',
  //   tag: 'Principal',
  //   enabled: true,
  //   isFactory: true,
  // },
]

export function getFactorySources() {
  const rawEnv =
    import.meta.env.VITE_DEFAULT_CATALOG_URLS ||
    import.meta.env.VITE_DEFAULT_CATALOG_URL ||
    ''

  const fromEnv = rawEnv
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean)
    .map((url, i) => ({
      id: `atlas-env-${i + 1}`,
      name: i === 0 ? 'Bóveda Principal R2' : `Bóveda R2 #${i + 1}`,
      url,
      type: url.toLowerCase().endsWith('.json') ? 'json' : 'worker',
      tag: i === 0 ? 'Principal' : `Servidor ${i + 1}`,
      enabled: true,
      isFactory: true,
    }))

  const seen = new Set()
  return [...HARDCODED_FACTORY_SOURCES, ...fromEnv].filter((src) => {
    if (!src.url || seen.has(src.url)) return false
    seen.add(src.url)
    return true
  })
}
