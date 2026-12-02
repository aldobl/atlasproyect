import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { fetchRemoteCatalog, normalizeCatalog } from '../services/romSourceService'
import { detectSystemFromFilename, SYSTEMS } from '../services/coreMapper'
import { inspectRomFile } from '../services/zipInspector'

const STORAGE_SOURCES = 'arcade_hub_sources_v1'
const STORAGE_RECENT = 'arcade_hub_recent_v1'
const STORAGE_FAVS = 'arcade_hub_favorites_v1'
const STORAGE_OVERRIDES = 'arcade_hub_overrides_v1'
const STORAGE_EMU_PREFS = 'arcade_hub_emu_prefs_v1'

const DEFAULT_EMU_PREFS = {
  crtOverlay: 'light',
  shader: 'disabled',
  aspectRatio: '4:3',
  bezel: true,
  vsync: 'disabled',  // Desactivado por defecto para máxima fluidez en móviles (GBA/90-120Hz)
  dataSource: 'cdn',  // 'cdn' | 'local'
}

function safeParse(key, fallback) {
  try {
    const val = localStorage.getItem(key)
    return val ? JSON.parse(val) : fallback
  } catch {
    return fallback
  }
}

export const useLibraryStore = defineStore('library', () => {
  const rawGames = ref([])
  const remoteSources = ref(safeParse(STORAGE_SOURCES, []))
  const recentIds = ref(safeParse(STORAGE_RECENT, []))
  const favoriteIds = ref(safeParse(STORAGE_FAVS, []))
  const overrides = ref(safeParse(STORAGE_OVERRIDES, {}))
  const emuPrefs = ref({ ...DEFAULT_EMU_PREFS, ...safeParse(STORAGE_EMU_PREFS, {}) })

  const activeGameId = ref(null)
  const detailGameId = ref(null)
  const editingGameId = ref(null)

  const searchQuery = ref('')
  const selectedSystem = ref('all')
  const loading = ref(false)
  const errorMsg = ref('')

  const games = computed(() =>
    rawGames.value.map((g) => {
      const ov = overrides.value[g.id]
      return ov ? { ...g, ...ov } : g
    })
  )

  const activeGame = computed(() => games.value.find((g) => g.id === activeGameId.value) || null)
  const detailGame = computed(() => games.value.find((g) => g.id === detailGameId.value) || null)
  const editingGame = computed(() => games.value.find((g) => g.id === editingGameId.value) || null)

  const filteredGames = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    return games.value.filter((g) => {
      const matchesSys = selectedSystem.value === 'all' || g.system === selectedSystem.value
      const matchesSearch =
        !q ||
        g.title.toLowerCase().includes(q) ||
        (g.genre || '').toLowerCase().includes(q) ||
        (g.system || '').toLowerCase().includes(q)
      return matchesSys && matchesSearch
    })
  })

  const gamesBySystem = computed(() => {
    const groups = {}
    for (const game of filteredGames.value) {
      const key = game.system || 'arcade'
      if (!groups[key]) {
        groups[key] = {
          system: key,
          label: SYSTEMS[key]?.label || key.toUpperCase(),
          items: [],
        }
      }
      groups[key].items.push(game)
    }
    return Object.values(groups)
  })

  const recentGames = computed(() =>
    recentIds.value
      .map((id) => games.value.find((g) => g.id === id))
      .filter(Boolean)
  )

  const favoriteGames = computed(() =>
    favoriteIds.value
      .map((id) => games.value.find((g) => g.id === id))
      .filter(Boolean)
  )

  const featuredGame = computed(
    () => recentGames.value[0] || favoriteGames.value[0] || games.value[0] || null
  )

  function isFavorite(gameId) {
    return favoriteIds.value.includes(gameId)
  }

  function toggleFavorite(gameId) {
    if (isFavorite(gameId)) {
      favoriteIds.value = favoriteIds.value.filter((id) => id !== gameId)
    } else {
      favoriteIds.value = [gameId, ...favoriteIds.value]
    }
    localStorage.setItem(STORAGE_FAVS, JSON.stringify(favoriteIds.value))
  }

  function updateGameOverride(gameId, patch) {
    overrides.value = {
      ...overrides.value,
      [gameId]: {
        ...(overrides.value[gameId] || {}),
        ...patch,
      },
    }
    try {
      localStorage.setItem(STORAGE_OVERRIDES, JSON.stringify(overrides.value))
    } catch {
      errorMsg.value = 'Espacio local lleno: usa URLs de Cloudflare R2 para carátulas.'
    }
  }

  function updateEmuPrefs(patch) {
    emuPrefs.value = { ...emuPrefs.value, ...patch }
    localStorage.setItem(STORAGE_EMU_PREFS, JSON.stringify(emuPrefs.value))
  }

  function mergeGames(newGames) {
    const existingIds = new Set(rawGames.value.map((g) => g.id))
    for (const item of newGames) {
      if (!existingIds.has(item.id)) {
        rawGames.value.unshift(item)
        existingIds.add(item.id)
      }
    }
  }

  async function addRemoteSource(url, { persist = true } = {}) {
    loading.value = true
    errorMsg.value = ''
    try {
      const catalog = await fetchRemoteCatalog(url)
      mergeGames(catalog.games)
      if (persist && /^https?:\/\//i.test(url) && !remoteSources.value.includes(url)) {
        remoteSources.value.push(url)
        localStorage.setItem(STORAGE_SOURCES, JSON.stringify(remoteSources.value))
      }
      return catalog
    } catch (err) {
      errorMsg.value = err.message
      throw err
    } finally {
      loading.value = false
    }
  }

  function removeRemoteSource(url) {
    remoteSources.value = remoteSources.value.filter((s) => s !== url)
    localStorage.setItem(STORAGE_SOURCES, JSON.stringify(remoteSources.value))
    rawGames.value = rawGames.value.filter((g) => g.sourceUrl !== url)
  }

  function importJsonObject(jsonObj) {
    const catalog = normalizeCatalog(jsonObj, 'archivo-json')
    mergeGames(catalog.games)
    return catalog
  }

  async function addLocalRomFile(file, forcedSystem = null, biosFile = null) {
    const inspection = await inspectRomFile(file)
    const system = forcedSystem || inspection.system || detectSystemFromFilename(file.name)
    const blobUrl = URL.createObjectURL(file)
    const biosUrl = biosFile ? URL.createObjectURL(biosFile) : ''
    const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')
    const stableId = `local-${file.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

    const existingIndex = rawGames.value.findIndex((g) => g.id === stableId)
    const newGame = {
      id: stableId,
      title: cleanTitle,
      fileName: file.name,
      system,
      core: null,
      romUrl: blobUrl,
      biosUrl,
      cover: '',
      year: '',
      genre: 'ROM Local',
      description: 'Cargada directamente desde tu dispositivo en esta sesión.',
      sourceName: 'Local',
      sourceUrl: 'local',
      isLocal: true,
      warning: inspection.warning || '',
    }

    if (existingIndex >= 0) {
      rawGames.value[existingIndex] = newGame
    } else {
      rawGames.value.unshift(newGame)
    }

    return {
      game: games.value.find((g) => g.id === stableId),
      warning: inspection.warning || '',
      detectedSystem: system,
    }
  }

  function launchGame(game) {
    detailGameId.value = null
    activeGameId.value = game.id
    recentIds.value = [game.id, ...recentIds.value.filter((id) => id !== game.id)].slice(0, 12)
    localStorage.setItem(STORAGE_RECENT, JSON.stringify(recentIds.value))
  }

  function closeGame() {
    activeGameId.value = null
  }

  function openDetail(game) {
    detailGameId.value = game.id
  }

  function closeDetail() {
    detailGameId.value = null
  }

  function openEdit(game) {
    editingGameId.value = game.id
  }

  function closeEdit() {
    editingGameId.value = null
  }

  function exportCatalogJson() {
    const payload = {
      name: 'Mi Salón Arcade',
      baseUrl: '',
      games: games.value.map((g) => ({
        id: g.id,
        title: g.title,
        fileName: g.fileName || '',
        system: g.system,
        ...(g.core ? { core: g.core } : {}),
        romUrl: g.isLocal ? `/${g.system}/${g.fileName || g.id.replace(/^local-/, '')}` : g.romUrl,
        ...(g.biosUrl && !g.biosUrl.startsWith('blob:') ? { biosUrl: g.biosUrl } : {}),
        cover: g.cover && !g.cover.startsWith('data:') ? g.cover : '',
        ...(g.year ? { year: g.year } : {}),
        genre: g.genre || 'Arcade',
        description: g.description || '',
      })),
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'catalog.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function initLibrary() {
    // 1. Auto-escaneo local en desarrollo (npm run dev)
    if (import.meta.env.DEV) {
      await addRemoteSource('/roms/auto-catalog.json', { persist: false }).catch(() => {})
    }

    // 2. Catálogo por defecto opcional (variable VITE_DEFAULT_CATALOG_URL en GitHub/Cloudflare)
    const envSource = (import.meta.env.VITE_DEFAULT_CATALOG_URL || '').trim()
    if (envSource) {
      await addRemoteSource(envSource, { persist: false }).catch(() => {})
    }

    // 3. Enlace compartible ?source=https://...
    const params = new URLSearchParams(window.location.search)
    const sharedSource = params.get('source')
    if (sharedSource && sharedSource !== envSource) {
      await addRemoteSource(sharedSource).catch(() => {})
    }

    // 4. Servidores Cloudflare R2 / Worker guardados localmente
    for (const url of [...remoteSources.value]) {
      if (url !== sharedSource && url !== envSource) {
        await addRemoteSource(url).catch(() => {})
      }
    }
  }

  function getShareableLink(sourceUrl) {
    const url = new URL(window.location.href)
    url.searchParams.set('source', sourceUrl)
    return url.toString()
  }

  return {
    games,
    remoteSources,
    emuPrefs,
    activeGame,
    detailGame,
    editingGame,
    searchQuery,
    selectedSystem,
    loading,
    errorMsg,
    filteredGames,
    gamesBySystem,
    recentGames,
    favoriteGames,
    featuredGame,
    isFavorite,
    toggleFavorite,
    updateGameOverride,
    updateEmuPrefs,
    addRemoteSource,
    removeRemoteSource,
    importJsonObject,
    addLocalRomFile,
    launchGame,
    closeGame,
    openDetail,
    closeDetail,
    openEdit,
    closeEdit,
    exportCatalogJson,
    initLibrary,
    getShareableLink,
  }
})
