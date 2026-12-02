function resolveUrl(path, baseUrl = '') {
  if (!path) return ''
  if (/^https?:\/\//i.test(path) || path.startsWith('blob:') || path.startsWith('data:')) return path
  const cleanBase = baseUrl.replace(/\/+$/, '')
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  return cleanBase ? `${cleanBase}${cleanPath}` : path
}

export function normalizeCatalog(raw, sourceUrl = 'local') {
  const baseUrl = raw.baseUrl || ''
  const games = Array.isArray(raw.games) ? raw.games : Array.isArray(raw) ? raw : []

  return {
    name: raw.name || 'Catálogo Externo',
    sourceUrl,
    games: games.map((g, idx) => {
      const resolvedRom = resolveUrl(g.romUrl, baseUrl)
      const fallbackName = resolvedRom.split('?')[0].split('/').pop() || ''
      return {
        id: g.id || `${sourceUrl}-${idx}-${g.title || 'rom'}`,
        title: g.title || 'Sin título',
        fileName: g.fileName || fallbackName,
        system: g.system || 'arcade',
        core: g.core || null,
        romUrl: resolvedRom,
        biosUrl: resolveUrl(g.biosUrl, baseUrl),
        cover: resolveUrl(g.cover, baseUrl),
        year: g.year || '',
        genre: g.genre || 'Arcade',
        description: g.description || '',
        sourceName: raw.name || 'Remoto',
        sourceUrl,
        isLocal: false,
      }
    }),
  }
}

export async function fetchRemoteCatalog(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}: No se pudo leer el catálogo JSON`)
  const data = await res.json()
  return normalizeCatalog(data, url)
}

export function compressCoverImage(file, maxWidth = 360, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Formato de imagen inválido'))
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        const dataUrl = canvas.toDataURL('image/webp', quality)
        resolve(dataUrl.startsWith('data:image/webp') ? dataUrl : canvas.toDataURL('image/jpeg', quality))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}
