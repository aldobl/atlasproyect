/**
 * Cloudflare Worker — Generador automático de catálogo desde R2
 */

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
  zip: 'arcade',
}

export default {
  async fetch(_request, env) {
    if (!env.ARCADE_BUCKET) {
      return new Response(
        JSON.stringify({ error: 'Falta vincular el bucket R2 como ARCADE_BUCKET en Bindings.' }),
        { status: 500, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
      )
    }

    const baseUrl = (env.PUBLIC_R2_URL || '').replace(/\/+$/, '')
    const covers = new Map()
    const biosMap = new Map()
    const roms = []

    let cursor = undefined
    let truncated = true
    while (truncated) {
      const listed = await env.ARCADE_BUCKET.list({ cursor })
      for (const obj of listed.objects) {
        const parts = obj.key.split('/')
        if (parts.length < 2) continue
        const folder = parts[0]
        const file = parts[parts.length - 1]
        if (!file || file.startsWith('.') || file.endsWith('.json')) continue

        const base = file.replace(/\.[^/.]+$/, '')
        const lowerBase = base.toLowerCase()
        const fullUrl = `${baseUrl}/${obj.key.split('/').map(encodeURIComponent).join('/')}`

        if (folder === 'covers') {
          covers.set(lowerBase, fullUrl)
        } else if (folder === 'bios') {
          biosMap.set(file.toLowerCase(), fullUrl)
        } else {
          const ext = file.split('.').pop()?.toLowerCase() || ''
          const system = VALID_SYSTEMS.has(folder) ? folder : (EXT_TO_SYS[ext] || 'arcade')
          roms.push({ system, file, base, lowerBase, fullUrl })
        }
      }
      truncated = listed.truncated
      cursor = listed.cursor
    }

    const qsoundUrl = biosMap.get('qsound_hle.zip') || ''
    const neogeoUrl = biosMap.get('neogeo.zip') || ''

    const games = roms.map((r) => {
      let biosUrl = ''
      if (r.system === 'arcade') {
        if (neogeoUrl && (r.lowerBase.includes('mslug') || r.lowerBase.includes('kof') || r.lowerBase.includes('samsho'))) {
          biosUrl = neogeoUrl
        } else if (qsoundUrl && (r.lowerBase.startsWith('dino') || r.lowerBase.startsWith('punisher') || r.lowerBase.startsWith('wof'))) {
          biosUrl = qsoundUrl
        }
      }

      return {
        id: `r2-${r.system}-${r.lowerBase}`,
        title: r.base.replace(/[_-]+/g, ' '),
        fileName: r.file,
        system: r.system,
        romUrl: r.fullUrl,
        biosUrl,
        cover: covers.get(r.lowerBase) || '',
        genre: r.system.toUpperCase(),
      }
    })

    return new Response(
      JSON.stringify({
        name: env.CATALOG_NAME || 'Mi Salón Arcade R2',
        baseUrl,
        updatedAt: new Date().toISOString(),
        games,
      }),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=60',
        },
      }
    )
  },
}
