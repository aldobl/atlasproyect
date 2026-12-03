function resolveUrl(path, baseUrl = '') {
  if (!path) return ''
  if (/^https?:\/\//i.test(path) || path.startsWith('blob:') || path.startsWith('data:')) return path
  const cleanBase = baseUrl.replace(/\/+$/, '')
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  return cleanBase ? `${cleanBase}${cleanPath}` : path
}

export function getWorkerBaseUrl(sourceUrl = '') {
  try {
    const u = new URL(sourceUrl)
    return u.origin
  } catch {
    return ''
  }
}

export function normalizeCatalog(raw, sourceMeta = {}) {
  const sourceUrl = typeof sourceMeta === 'string' ? sourceMeta : sourceMeta.url || 'local'
  const sourceId = typeof sourceMeta === 'string' ? sourceMeta : sourceMeta.id || sourceUrl
  const sourceTag = typeof sourceMeta === 'string' ? '' : sourceMeta.tag || ''
  const sourceName =
    (typeof sourceMeta === 'object' && sourceMeta.name) || raw.name || 'AtlasProyect Vault'
  const baseUrl = raw.baseUrl || ''
  const games = Array.isArray(raw.games) ? raw.games : Array.isArray(raw) ? raw : []

  return {
    name: sourceName,
    sourceUrl,
    sourceId,
    sourceTag,
    supportsAdmin: Boolean(raw.supportsAdmin),
    privateStream: Boolean(raw.privateStream),
    games: games.map((g, idx) => {
      const resolvedRom = resolveUrl(g.romUrl, baseUrl)
      const fallbackName = resolvedRom.split('?')[0].split('/').pop() || ''
      const rawGameId = g.id || `${sourceId}-${idx}-${g.title || 'rom'}`
      return {
        id: rawGameId,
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
        sizeBytes: g.sizeBytes || 0,
        hardwareTier: Number(g.hardwareTier || (g.system === 'psx' || g.system === 'n64' ? 3 : 1)),
        vsync: g.vsync || 'disabled',
        defaultShader: g.defaultShader || 'disabled',
        controlProfile: g.controlProfile || 'auto',
        shellTheme: g.shellTheme || 'auto',
        hidden: Boolean(g.hidden),
        sourceName,
        sourceTag,
        sourceId,
        sourceUrl,
        supportsWorkerAdmin: Boolean(raw.supportsAdmin),
        isLocal: false,
      }
    }),
  }
}

export async function fetchRemoteCatalog(sourceMeta, { adminKey = '', accessKey = '' } = {}) {
  const url = typeof sourceMeta === 'string' ? sourceMeta : sourceMeta.url
  const headers = {}
  if (adminKey) headers['X-Admin-Key'] = adminKey
  if (accessKey) headers['X-Access-Key'] = accessKey
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`HTTP ${res.status}: No se pudo leer el catálogo`)
  const data = await res.json()
  return normalizeCatalog(data, sourceMeta)
}

export async function verifyWorkerAdminKey(sourceUrl, adminKey) {
  const origin = getWorkerBaseUrl(sourceUrl)
  if (!origin) throw new Error('URL de Worker inválida.')
  const res = await fetch(`${origin}/admin/verify`, {
    method: 'POST',
    headers: { 'X-Admin-Key': adminKey },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Error ${res.status}: Clave inválida`)
  }
  return data
}

export async function saveWorkerAdminConfig(sourceUrl, adminKey, gameId, patch) {
  const origin = getWorkerBaseUrl(sourceUrl)
  const res = await fetch(`${origin}/admin/config`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Key': adminKey,
    },
    body: JSON.stringify({ gameId, patch }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Error ${res.status} al guardar en R2`)
  }
  return data
}

export async function uploadWorkerCover(sourceUrl, adminKey, gameId, blob) {
  const origin = getWorkerBaseUrl(sourceUrl)
  const res = await fetch(`${origin}/admin/cover?id=${encodeURIComponent(gameId)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': blob.type || 'image/webp',
      'X-Admin-Key': adminKey,
    },
    body: blob,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Error ${res.status} al subir carátula a R2`)
  }
  return data.coverUrl
}

export function compressCoverImage(file, maxWidth = 420, quality = 0.84) {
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
        const finalType = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg'
        canvas.toBlob(
          (blob) => {
            resolve({
              dataUrl: finalType === 'image/webp' ? dataUrl : canvas.toDataURL('image/jpeg', quality),
              blob,
            })
          },
          finalType,
          quality
        )
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Sube una ROM o BIOS directamente a tu Cloudflare R2 vía Worker reportando progreso real (0-100%).
 */
export function uploadWorkerRom(sourceUrl, adminKey, { system, file, onProgress = null }) {
  const origin = getWorkerBaseUrl(sourceUrl)
  if (!origin) return Promise.reject(new Error('URL de Cloudflare Worker inválida.'))
  if (!adminKey) return Promise.reject(new Error('Desbloquea primero tu ADMIN_KEY en Clave R2.'))

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const target = `${origin}/admin/rom?system=${encodeURIComponent(system)}&file=${encodeURIComponent(file.name)}`
    xhr.open('PUT', target)
    xhr.setRequestHeader('X-Admin-Key', adminKey)
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100))
        onProgress(pct, ev.loaded, ev.total)
      }
    }

    xhr.onload = () => {
      let parsed = {}
      try {
        parsed = JSON.parse(xhr.responseText || '{}')
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && parsed.ok) {
        if (typeof onProgress === 'function') onProgress(100, file.size, file.size)
        resolve(parsed)
      } else {
        reject(new Error(parsed.error || `Error HTTP ${xhr.status} al subir ROM. Verifica que tu Worker esté actualizado a v0.8.`))
      }
    }

    xhr.onerror = () => reject(new Error('Error de red al subir la ROM a Cloudflare R2.'))
    xhr.send(file)
  })
}
