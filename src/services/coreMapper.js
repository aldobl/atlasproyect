export const SYSTEMS = {
  arcade: {
    label: 'Arcade / Neo Geo',
    core: 'fbneo',
    libretroDir: 'FBNeo_-_Arcade_Games',
    defaultTier: 1,
    color: 'from-amber-500 to-red-600',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  mame: {
    label: 'MAME 2003+',
    core: 'mame2003_plus',
    libretroDir: 'MAME',
    defaultTier: 1,
    color: 'from-orange-500 to-rose-700',
    badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  nes: {
    label: 'Nintendo NES',
    core: 'nes',
    libretroDir: 'Nintendo_-_Nintendo_Entertainment_System',
    defaultTier: 1,
    color: 'from-red-500 to-rose-700',
    badge: 'bg-red-500/20 text-red-300 border-red-500/40',
  },
  snes: {
    label: 'Super Nintendo',
    core: 'snes',
    libretroDir: 'Nintendo_-_Super_Nintendo_Entertainment_System',
    defaultTier: 1,
    color: 'from-purple-500 to-indigo-600',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  gba: {
    label: 'Game Boy Advance',
    core: 'gba',
    libretroDir: 'Nintendo_-_Game_Boy_Advance',
    defaultTier: 1,
    color: 'from-indigo-500 to-blue-600',
    badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  },
  gb: {
    label: 'Game Boy / Color',
    core: 'gb',
    libretroDir: 'Nintendo_-_Game_Boy_Color',
    defaultTier: 1,
    color: 'from-emerald-500 to-teal-600',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  segaMD: {
    label: 'Sega Genesis',
    core: 'segaMD',
    libretroDir: 'Sega_-_Mega_Drive_-_Genesis',
    defaultTier: 1,
    color: 'from-cyan-500 to-blue-700',
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  },
  n64: {
    label: 'Nintendo 64',
    core: 'n64',
    libretroDir: 'Nintendo_-_Nintendo_64',
    defaultTier: 3,
    color: 'from-green-500 to-emerald-700',
    badge: 'bg-green-500/20 text-green-300 border-green-500/40',
  },
  psx: {
    label: 'PlayStation',
    core: 'psx',
    libretroDir: 'Sony_-_PlayStation',
    defaultTier: 3,
    color: 'from-sky-500 to-slate-600',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
}

export const HARDWARE_TIERS = [
  { id: 1, label: 'Nivel 1 — Ligero (Corre en casi cualquier equipo)', short: 'Ligero' },
  { id: 2, label: 'Nivel 2 — Medio (4+ GB RAM recomendado)', short: 'Medio' },
  { id: 3, label: 'Nivel 3 — Exigente (PS1 / N64 / 6+ GB RAM)', short: 'Exigente' },
]

export const AVAILABLE_CORES = [
  { id: 'fbneo', label: 'FinalBurn Neo (Ideal Arcade / Netplay)' },
  { id: 'fbalpha2012_cps1', label: 'FBAlpha 2012 CPS-1 (Cadillacs / Capcom)' },
  { id: 'fbalpha2012_cps2', label: 'FBAlpha 2012 CPS-2 (Capcom)' },
  { id: 'mame2003_plus', label: 'MAME 2003-Plus (Arcade clásico 0.78)' },
  { id: 'snes', label: 'SNES9x (Super Nintendo)' },
  { id: 'nes', label: 'FCEUmm / Nestopia (NES)' },
  { id: 'gba', label: 'mGBA (Game Boy Advance)' },
  { id: 'gb', label: 'Gambatte (Game Boy / Color)' },
  { id: 'segaMD', label: 'Genesis Plus GX (Sega Genesis)' },
  { id: 'n64', label: 'Mupen64Plus (Nintendo 64)' },
  { id: 'psx', label: 'PCSX ReARMed (PlayStation)' },
]

export const WEBGL_SHADERS = [
  { id: 'disabled', label: 'Sin shader WebGL (Nítido)', desc: 'Máximo rendimiento en cualquier móvil' },
  { id: 'crt-easymode.glslp', label: 'CRT EasyMode', desc: 'Scanlines nítidos y ligeros (recomendado)' },
  { id: 'crt-geom.glslp', label: 'CRT Geom (Tubo curvo)', desc: 'Curvatura clásica de televisor arcade' },
  { id: 'crt-mattias.glslp', label: 'CRT Mattias', desc: 'Estilo CRT retro intenso con brillo fosforescente' },
  { id: '2xScaleHQ.glslp', label: '2x ScaleHQ', desc: 'Suaviza los píxeles sin líneas CRT' },
]

const EXT_MAP = {
  nes: 'nes',
  sfc: 'snes',
  smc: 'snes',
  gba: 'gba',
  gb: 'gb',
  gbc: 'gb',
  md: 'segaMD',
  gen: 'segaMD',
  smd: 'segaMD',
  bin: 'segaMD',
  z64: 'n64',
  n64: 'n64',
  v64: 'n64',
  iso: 'psx',
  chd: 'psx',
  pbp: 'psx',
  zip: 'arcade',
}

export function detectSystemFromFilename(filename = '') {
  const ext = filename.split('.').pop()?.toLowerCase() || ''
  return EXT_MAP[ext] || 'arcade'
}

export function getCoreForGame(game) {
  if (game?.core) return game.core
  return SYSTEMS[game?.system]?.core || 'fbneo'
}

export function buildLibretroCoverUrl(title = '', system = 'arcade') {
  const dir = SYSTEMS[system]?.libretroDir || 'FBNeo_-_Arcade_Games'
  const cleanName = title
    .trim()
    .replace(/[&*/:`<>?\\|"]/g, '_')
  if (!cleanName) return ''
  return `https://thumbnails.libretro.com/${dir}/Named_Boxarts/${encodeURIComponent(cleanName)}.png`
}

export const CONTROL_PROFILES = [
  { id: 'auto', label: 'Automático según consola' },
  { id: '2btn', label: '2 Botones (B + A — NES / GB / Clásicos)' },
  { id: 'gba', label: 'GBA (B + A + L / R)' },
  { id: '3btn', label: 'Sega 3 Botones (A + B + C)' },
  { id: '4btn', label: '4 Botones + L/R (SNES / PS1)' },
  { id: 'arcade4', label: 'Arcade 4 Botones + Coin/Start' },
  { id: 'arcade6', label: 'Arcade 6 Botones (Lucha) + Coin/Start' },
]

export const SHELL_THEMES = [
  { id: 'auto', label: 'Automática según consola' },
  { id: 'arcade', label: 'Cabina Arcade Neón' },
  { id: 'gb', label: 'Portátil Game Boy Clásica' },
  { id: 'gba', label: 'Portátil GBA Índigo' },
  { id: 'nes', label: 'Consola NES Retro' },
  { id: 'snes', label: 'Super Nintendo Clásica' },
  { id: 'sega', label: 'Sega Genesis Dark' },
  { id: 'psx', label: 'PlayStation Titanio' },
]

export function resolveControlProfile(game) {
  if (game?.controlProfile && game.controlProfile !== 'auto') return game.controlProfile
  switch (game?.system) {
    case 'nes':
    case 'gb':
      return '2btn'
    case 'gba':
      return 'gba'
    case 'segaMD':
      return '3btn'
    case 'snes':
    case 'psx':
    case 'n64':
      return '4btn'
    case 'arcade':
    case 'mame':
      return 'arcade4'
    default:
      return '4btn'
  }
}

export function resolveShellTheme(game) {
  if (game?.shellTheme && game.shellTheme !== 'auto') return game.shellTheme
  switch (game?.system) {
    case 'gb':
      return 'gb'
    case 'gba':
      return 'gba'
    case 'nes':
      return 'nes'
    case 'snes':
      return 'snes'
    case 'segaMD':
      return 'sega'
    case 'psx':
    case 'n64':
      return 'psx'
    default:
      return 'arcade'
  }
}

export const MULTIPLAYER_SYSTEMS = new Set(['arcade', 'mame', 'nes', 'snes', 'segaMD', 'gba'])

export function isMultiplayerCompatible(game) {
  return Boolean(game && !game.isLocal && MULTIPLAYER_SYSTEMS.has(game.system))
}
