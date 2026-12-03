/**
 * AtlasProyect — Cloudflare Worker v0.8 (Multi-Bucket compatible + Admin R2 + Modo Privado)
 *
 * Puedes desplegar varios Workers iguales (ej: uno para Arcade/Nintendo, otro para PS1/N64)
 * y registrar todos en AtlasProyect desde el Panel Administrador o src/config/defaultSources.js.
 *
 * Variables en Cloudflare Dashboard -> Worker -> Configuración:
 *  - Binding R2:       ARCADE_BUCKET        (tu bucket de ROMs)
 *  - Variable Texto:   PUBLIC_R2_URL        (ej: https://pub-xxxx.r2.dev — opcional si usas STREAM_VIA_WORKER)
 *  - Secreto:          ADMIN_KEY            (tu clave secreta para editar fichas, covers y ajustes desde la web)
 *  - Variable Texto:   CATALOG_NAME         (opcional, ej: "Bóveda Arcade 90s" o "Bóveda PS1")
 *  - Variable Texto:   STREAM_VIA_WORKER    (opcional: "true" para mantener el bucket R2 100% PRIVADO)
 *  - Secreto:          ACCESS_KEY           (opcional: clave para acceso privado ?key=...)
 */

const ADMIN_CONFIG_KEY = '_meta/admin-config.json'

const VALID_SYSTEMS = new Set([
  'arcade',
  'mame',
  'nes',
  'snes',
  'gba',
  'gb',
  'segaMD',
  'n64',
  'psx',
])

const EXT_TO_SYS = {
  nes: 'nes',
  sfc: 'snes',
  smc: 'snes',
  gba: 'gba',
  gb: 'gb',
  gbc: 'gb',
  md: 'segaMD',
  gen: 'segaMD',
  z64: 'n64',
  n64: 'n64',
  iso: 'psx',
  chd: 'psx',
  pbp: 'psx',
  zip: 'arcade',
}

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key, X-Access-Key',
    ...extra,
  }
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders({
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    }),
  })
}

function encodeKeyToToken(key) {
  const bytes = new TextEncoder().encode(key)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decodeTokenToKey(token) {
  const b64 = token.replace(/-/g, '+').replace(/_/g, '/')
  const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  const bin = atob(pad)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

function isAdminAuthorized(request, env) {
  const expected = (env.ADMIN_KEY || '').trim()
  if (!expected) return false
  const provided = (request.headers.get('X-Admin-Key') || '').trim()
  return provided.length > 0 && provided === expected
}

function isAccessAuthorized(request, url, env) {
  const expected = (env.ACCESS_KEY || '').trim()
  if (!expected) return true
  if (isAdminAuthorized(request, env)) return true
  const provided = (request.headers.get('X-Access-Key') || url.searchParams.get('key') || '').trim()
  return provided === expected
}

async function readAdminConfig(bucket) {
  try {
    const obj = await bucket.get(ADMIN_CONFIG_KEY)
    if (!obj) return { games: {} }
    const parsed = await obj.json()
    return parsed && typeof parsed === 'object' ? { games: parsed.games || {} } : { games: {} }
  } catch {
    return { games: {} }
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() })
    }

    if (!env.ARCADE_BUCKET) {
      return jsonResponse({ error: 'Falta vincular el bucket R2 como ARCADE_BUCKET en Bindings.' }, 500)
    }

    const url = new URL(request.url)
    const pathname = url.pathname.replace(/\/+$/, '') || '/'
    const workerOrigin = url.origin
    const publicR2 = (env.PUBLIC_R2_URL || '').replace(/\/+$/, '')
    const usePrivateStream = String(env.STREAM_VIA_WORKER || '').toLowerCase() === 'true' || !publicR2

    // 1. Verificar clave Admin
    if (pathname === '/admin/verify' && request.method === 'POST') {
      if (!env.ADMIN_KEY) {
        return jsonResponse({ ok: false, error: 'Falta configurar la variable ADMIN_KEY en Cloudflare.' }, 400)
      }
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ ok: false, error: 'Clave de administrador incorrecta.' }, 401)
      }
      return jsonResponse({
        ok: true,
        name: env.CATALOG_NAME || 'AtlasProyect Vault',
        privateStream: usePrivateStream,
      })
    }

    // 2. Guardar configuración global de un juego en R2 (_meta/admin-config.json)
    if (pathname === '/admin/config' && request.method === 'PUT') {
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ error: 'No autorizado. Verifica tu ADMIN_KEY.' }, 401)
      }
      const body = await request.json()
      const current = await readAdminConfig(env.ARCADE_BUCKET)

      if (body.gameId && body.patch) {
        current.games[body.gameId] = {
          ...(current.games[body.gameId] || {}),
          ...body.patch,
          updatedAt: new Date().toISOString(),
        }
      } else if (body.games && typeof body.games === 'object') {
        current.games = body.games
      } else {
        return jsonResponse({ error: 'Formato inválido: envía { gameId, patch }' }, 400)
      }

      await env.ARCADE_BUCKET.put(ADMIN_CONFIG_KEY, JSON.stringify(current, null, 2), {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
      })

      return jsonResponse({ ok: true, savedGameId: body.gameId || 'all' })
    }

    // 3. Subir carátula desde el Admin directamente a R2 (covers/<id>.webp)
    if (pathname === '/admin/cover' && request.method === 'PUT') {
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ error: 'No autorizado para subir carátulas.' }, 401)
      }
      const rawId = (url.searchParams.get('id') || 'cover').toLowerCase().replace(/[^a-z0-9_-]/g, '')
      const contentType = request.headers.get('Content-Type') || 'image/webp'
      const ext = contentType.includes('png') ? 'png' : contentType.includes('jpeg') || contentType.includes('jpg') ? 'jpg' : 'webp'
      const key = `covers/${rawId}.${ext}`
      const bytes = await request.arrayBuffer()

      if (!bytes.byteLength || bytes.byteLength > 2 * 1024 * 1024) {
        return jsonResponse({ error: 'La carátula debe pesar menos de 2 MB.' }, 400)
      }

      await env.ARCADE_BUCKET.put(key, bytes, {
        httpMetadata: { contentType, cacheControl: 'public, max-age=31536000' },
      })

      const tokenParam = env.ACCESS_KEY ? `?key=${encodeURIComponent(env.ACCESS_KEY)}&v=${Date.now()}` : `?v=${Date.now()}`
      const coverUrl = usePrivateStream
        ? `${workerOrigin}/asset/${encodeKeyToToken(key)}${tokenParam}`
        : `${publicR2}/${key}?v=${Date.now()}`

      return jsonResponse({ ok: true, key, coverUrl })
    }


    // 3b. Subir ROM o BIOS directamente desde el Panel Admin hacia R2 (PUT /admin/rom?system=arcade&file=dino.zip)
    if (pathname === '/admin/rom' && request.method === 'PUT') {
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ error: 'No autorizado para subir ROMs. Verifica tu ADMIN_KEY.' }, 401)
      }

      const rawSystem = (url.searchParams.get('system') || 'arcade').trim()
      const allowedFolders = new Set([...VALID_SYSTEMS, 'bios'])
      const folder = allowedFolders.has(rawSystem) ? rawSystem : 'arcade'

      const rawFile = (url.searchParams.get('file') || '').trim()
      const cleanFile = rawFile.replace(/[^a-zA-Z0-9._\- ()]/g, '_').replace(/^\.+/, '')
      if (!cleanFile || cleanFile.length < 3 || !cleanFile.includes('.')) {
        return jsonResponse({ error: 'Nombre de archivo inválido (debe incluir extensión, ej: juego.zip o juego.gba).' }, 400)
      }

      const contentLength = Number(request.headers.get('Content-Length') || 0)
      if (contentLength > 95 * 1024 * 1024) {
        return jsonResponse({ error: 'El archivo excede 95 MB (límite de subida directa por Worker). Sube ISOs grandes desde el panel R2.' }, 413)
      }

      const key = `${folder}/${cleanFile}`
      await env.ARCADE_BUCKET.put(key, request.body, {
        httpMetadata: {
          contentType: request.headers.get('Content-Type') || 'application/octet-stream',
          cacheControl: 'public, max-age=86400',
        },
      })

      const base = cleanFile.replace(/\.[^/.]+$/, '').toLowerCase()
      const gameId = folder === 'bios' ? `bios-${base}` : `r2-${folder}-${base}`

      return jsonResponse({
        ok: true,
        key,
        folder,
        fileName: cleanFile,
        gameId,
      })
    }

    // 3c. Eliminar ROM desde el Panel Admin (opcional)
    if (pathname === '/admin/rom' && request.method === 'DELETE') {
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ error: 'No autorizado.' }, 401)
      }
      const key = (url.searchParams.get('key') || '').trim()
      if (!key || key.startsWith('_meta/') || !key.includes('/')) {
        return jsonResponse({ error: 'Ruta de archivo inválida.' }, 400)
      }
      await env.ARCADE_BUCKET.delete(key)
      return jsonResponse({ ok: true, deleted: key })
    }

    // 4. Streaming privado / opaco de archivos desde R2
    if (pathname.startsWith('/asset/') && (request.method === 'GET' || request.method === 'HEAD')) {
      if (!isAccessAuthorized(request, url, env)) {
        return jsonResponse({ error: 'Acceso restringido.' }, 403)
      }
      const token = pathname.slice('/asset/'.length)
      let key = ''
      try {
        key = decodeTokenToKey(token)
      } catch {
        return new Response('Token inválido', { status: 400, headers: corsHeaders() })
      }
      if (!key || key.startsWith('_meta/')) {
        return new Response('Prohibido', { status: 403, headers: corsHeaders() })
      }

      const obj = await env.ARCADE_BUCKET.get(key)
      if (!obj) {
        return new Response('Archivo no encontrado', { status: 404, headers: corsHeaders() })
      }

      const headers = new Headers(corsHeaders())
      obj.writeHttpMetadata(headers)
      headers.set('ETag', obj.httpEtag)
      headers.set('Cache-Control', 'public, max-age=86400')
      return new Response(request.method === 'HEAD' ? null : obj.body, { headers })
    }

    // 5. Listado principal del catálogo
    if (request.method === 'GET' && (pathname === '/' || pathname === '/catalog')) {
      if (!isAccessAuthorized(request, url, env)) {
        return jsonResponse({ error: 'Catálogo privado: se requiere clave de acceso.' }, 403)
      }

      const isAdmin = isAdminAuthorized(request, env)
      const adminConfig = await readAdminConfig(env.ARCADE_BUCKET)
      const accessKeyQuery = env.ACCESS_KEY ? `?key=${encodeURIComponent(env.ACCESS_KEY)}` : ''

      const makeAssetUrl = (key) => {
        if (usePrivateStream) {
          return `${workerOrigin}/asset/${encodeKeyToToken(key)}${accessKeyQuery}`
        }
        return `${publicR2}/${key.split('/').map(encodeURIComponent).join('/')}`
      }

      const covers = new Map()
      const biosMap = new Map()
      const roms = []

      let cursor = undefined
      let truncated = true
      while (truncated) {
        const listed = await env.ARCADE_BUCKET.list({ cursor })
        for (const obj of listed.objects) {
          if (obj.key.startsWith('_meta/')) continue
          const parts = obj.key.split('/')
          if (parts.length < 2) continue
          const folder = parts[0]
          const file = parts[parts.length - 1]
          if (!file || file.startsWith('.') || file.endsWith('.json')) continue

          const base = file.replace(/\.[^/.]+$/, '')
          const lowerBase = base.toLowerCase()
          const fullUrl = makeAssetUrl(obj.key)

          if (folder === 'covers') {
            covers.set(lowerBase, fullUrl)
          } else if (folder === 'bios') {
            biosMap.set(file.toLowerCase(), fullUrl)
          } else {
            const ext = file.split('.').pop()?.toLowerCase() || ''
            const system = VALID_SYSTEMS.has(folder) ? folder : (EXT_TO_SYS[ext] || 'arcade')
            roms.push({ system, file, base, lowerBase, fullUrl, size: obj.size || 0 })
          }
        }
        truncated = listed.truncated
        cursor = listed.cursor
      }

      const qsoundUrl = biosMap.get('qsound_hle.zip') || ''
      const neogeoUrl = biosMap.get('neogeo.zip') || ''
      const psxBiosUrl = biosMap.get('scph5501.bin') || biosMap.get('scph1001.bin') || ''

      const games = roms
        .map((r) => {
          const id = `r2-${r.system}-${r.lowerBase}`
          const cfg = adminConfig.games[id] || {}

          let defaultBios = ''
          if (r.system === 'arcade') {
            if (neogeoUrl && (r.lowerBase.includes('mslug') || r.lowerBase.includes('kof') || r.lowerBase.includes('samsho'))) {
              defaultBios = neogeoUrl
            } else if (qsoundUrl && (r.lowerBase.startsWith('dino') || r.lowerBase.startsWith('punisher') || r.lowerBase.startsWith('wof'))) {
              defaultBios = qsoundUrl
            }
          } else if (r.system === 'psx' && psxBiosUrl) {
            defaultBios = psxBiosUrl
          }

          const defaultTier = r.system === 'psx' || r.system === 'n64' ? 3 : r.size > 40 * 1024 * 1024 ? 2 : 1

          return {
            id,
            title: cfg.title || r.base.replace(/[_-]+/g, ' '),
            fileName: r.file,
            system: cfg.system || r.system,
            core: cfg.core || null,
            romUrl: r.fullUrl,
            biosUrl: cfg.biosUrl || defaultBios,
            cover: cfg.cover || covers.get(r.lowerBase) || '',
            year: cfg.year || '',
            genre: cfg.genre || r.system.toUpperCase(),
            description: cfg.description || '',
            sizeBytes: r.size,
            hardwareTier: Number(cfg.hardwareTier || defaultTier),
            vsync: cfg.vsync || 'disabled',
            defaultShader: cfg.defaultShader || 'disabled',
            controlProfile: cfg.controlProfile || 'auto',
            shellTheme: cfg.shellTheme || 'auto',
            hidden: Boolean(cfg.hidden),
          }
        })
        .filter((g) => isAdmin || !g.hidden)

      return jsonResponse(
        {
          name: env.CATALOG_NAME || 'AtlasProyect Vault',
          baseUrl: usePrivateStream ? workerOrigin : publicR2,
          supportsAdmin: Boolean(env.ADMIN_KEY),
          privateStream: usePrivateStream,
          updatedAt: new Date().toISOString(),
          games,
        },
        200,
        { 'Cache-Control': isAdmin ? 'no-store' : 'public, max-age=30' }
      )
    }

    return jsonResponse({ error: 'Ruta no encontrada' }, 404)
  },
}
