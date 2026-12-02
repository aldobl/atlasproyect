import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'

const KNOWN_SYSTEMS = new Set(['arcade', 'mame', 'nes', 'snes', 'gba', 'gb', 'segaMD', 'n64', 'psx'])
const EXT_TO_SYS = {
  nes: 'nes',
  sfc: 'snes',
  smc: 'snes',
  gba: 'gba',
  gb: 'gb',
  gbc: 'gb',
  md: 'segaMD',
  gen: 'segaMD',
  smd: 'segaMD',
  z64: 'n64',
  n64: 'n64',
  v64: 'n64',
  iso: 'psx',
  chd: 'psx',
  pbp: 'psx',
  zip: 'arcade',
}

function localRomsAutoCatalog() {
  return {
    name: 'local-roms-auto-catalog',
    configureServer(server) {
      server.middlewares.use('/roms/auto-catalog.json', (_req, res) => {
        const publicRoot = path.resolve('public')
        const romsRoot = path.join(publicRoot, 'roms')
        const coversRoot = path.join(publicRoot, 'covers')
        const biosRoot = path.join(romsRoot, 'bios')
        const games = []

        const findCover = (baseName) => {
          for (const ext of ['.webp', '.jpg', '.jpeg', '.png']) {
            if (fs.existsSync(path.join(coversRoot, baseName + ext))) {
              return `/covers/${baseName}${ext}`
            }
          }
          return ''
        }

        const hasQsoundBios = fs.existsSync(path.join(biosRoot, 'qsound_hle.zip'))
        const hasNeogeoBios = fs.existsSync(path.join(biosRoot, 'neogeo.zip'))

        const scanDir = (dir, folderSystem = null) => {
          if (!fs.existsSync(dir)) return
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const fullPath = path.join(dir, entry.name)
            if (entry.isDirectory()) {
              if (entry.name === 'bios') continue
              scanDir(fullPath, KNOWN_SYSTEMS.has(entry.name) ? entry.name : folderSystem)
            } else {
              if (entry.name.startsWith('.') || entry.name.endsWith('.json')) continue
              const ext = path.extname(entry.name).slice(1).toLowerCase()
              const baseName = path.basename(entry.name, path.extname(entry.name))
              const relUrl = '/' + path.relative(publicRoot, fullPath).replace(/\\/g, '/')
              const system = folderSystem || EXT_TO_SYS[ext] || 'arcade'

              let biosUrl = ''
              const lowerBase = baseName.toLowerCase()
              if (system === 'arcade') {
                if (hasNeogeoBios && (lowerBase.includes('mslug') || lowerBase.includes('kof') || lowerBase.includes('samsho'))) {
                  biosUrl = '/roms/bios/neogeo.zip'
                } else if (hasQsoundBios && (lowerBase.startsWith('dino') || lowerBase.startsWith('punisher') || lowerBase.startsWith('wof'))) {
                  biosUrl = '/roms/bios/qsound_hle.zip'
                }
              }

              games.push({
                id: `folder-${system}-${lowerBase}`,
                title: baseName.replace(/[_-]+/g, ' '),
                fileName: entry.name,
                system,
                romUrl: relUrl,
                biosUrl,
                cover: findCover(baseName),
                genre: system.toUpperCase(),
                hardwareTier: system === 'psx' || system === 'n64' ? 3 : 1,
                description: 'Cargado automáticamente desde tu carpeta local public/roms.',
              })
            }
          }
        }

        scanDir(romsRoot)
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ name: 'AtlasProyect Local', baseUrl: '', games }))
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [vue(), tailwindcss(), localRomsAutoCatalog()],
})
