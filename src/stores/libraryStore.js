import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  fetchRemoteCatalog,
  normalizeCatalog,
  verifyWorkerAdminKey,
  saveWorkerAdminConfig,
  uploadWorkerCover,
} from '../services/romSourceService'
import { detectSystemFromFilename, SYSTEMS } from '../services/coreMapper'
import { inspectRomFile } from '../services/zipInspector'
import { detectDeviceProfile, evaluateGameCompatibility } from '../services/hardwareService'
import {
  listOfflineRoms,
  cacheGameOffline,
  removeOfflineRom,
  MAX_OFFLINE_GAMES,
} from '../services/offlineRomService'
import { listPendingSyncStates } from '../services/saveStateService'

const STORAGE_SOURCES = 'atlas_sources_v1'
const STORAGE_RECENT = 'atlas_recent_v1'
const STORAGE_FAVS = 'atlas_favorites_v1'
const STORAGE_OVERRIDES = 'atlas_overrides_v1'
const STORAGE_EMU_PREFS = 'atlas_emu_prefs_v1'
const STORAGE_CATALOG_CACHE = 'atlas_catalog_cache_v1'
const STORAGE_ADMIN_KEY = 'atlas_admin_key_session'

const DEFAULT_EMU_PREFS = {
  crtOverlay: 'light',
  shader: 'disabled',
  aspectRatio: '4:3',
  bezel: true,
  vsync: 'disabled',
  dataSource: 'cdn',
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

  // Hardware & red
  const deviceProfile = ref(detectDeviceProfile())
  const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)

  // Bóveda Offline (máx 3 ROMs) y partidas pendientes de sincronización
  const offlineList = ref([])
  const downloadingOfflineId = ref(null)
  const pendingSyncCount = ref(0)

  // Estado de Administrador (persiste solo en sessionStorage por seguridad)
  const adminKey = ref(sessionStorage.getItem(STORAGE_ADMIN_KEY) || '')
  const isAdmin = ref(false)
  const primaryWorkerUrl = ref('')

  const activeGameId = ref(null)
  const detailGameId = ref(null)
  const editingGameId = ref(null)

  const searchQuery = ref('')
  const selectedSystem = ref('all')
  const onlyCompatible = ref(false)
  const loading = ref(false)
  const errorMsg = ref('')

  const offlineIdsSet = computed(() => new Set(offlineList.value.map((x) => x.id)))

  const games = computed(() =>
    rawGames.value
      .map((g) => {
        const ov = overrides.value[g.id]
        const merged = ov ? { ...g, ...ov } : g
        return {
          ...merged,
          isOfflineReady: offlineIdsSet.value.has(merged.id),
          compat: evaluateGameCompatibility(merged, deviceProfile.value),
        }
      })
      .filter((g) => isAdmin.value || !g.hidden)
  )

  const activeGame = computed(() => games.value.find((g) => g.id === activeGameId.value) || null)
  const detailGame = computed(() => games.value.find((g) => g.id === detailGameId.value) || null)
  const editingGame = computed(() => games.value.find((g) => g.id === editingGameId.value) || null)

  const filteredGames = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    return games.value.filter((g) => {
      if (!isOnline.value && !g.isOfflineReady && !g.isLocal) return false
      if (onlyCompatible.value && g.compat.status === 'heavy') return false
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

  const offlineGames = computed(() => games.value.filter((g) => g.isOfflineReady))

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
    () =>
      (isOnline.value ? recentGames.value[0] || favoriteGames.value[0] || games.value[0] : offlineGames.value[0]) ||
      null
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
      errorMsg.value = 'Espacio local lleno: guarda tus carátulas en Cloudflare R2 desde Modo Admin.'
    }
  }

  async function saveGameAsAdmin(game, patch, coverBlob = null) {
    const targetSource = game.sourceUrl && /^https?:\/\//i.test(game.sourceUrl) ? game.sourceUrl : primaryWorkerUrl.value

    // Si estamos autenticados como Admin contra Cloudflare Worker, guardamos globalmente en R2
    if (isAdmin.value && adminKey.value && targetSource) {
      const finalPatch = { ...patch }
      if (coverBlob) {
        const uploadedUrl = await uploadWorkerCover(targetSource, adminKey.value, game.id, coverBlob)
        finalPatch.cover = uploadedUrl
      }
      await saveWorkerAdminConfig(targetSource, adminKey.value, game.id, finalPatch)

      // Actualiza el juego en memoria inmediatamente y limpia override local obsoleto
      const idx = rawGames.value.findIndex((g) => g.id === game.id)
      if (idx >= 0) {
        rawGames.value[idx] = { ...rawGames.value[idx], ...finalPatch }
      }
      if (overrides.value[game.id]) {
        const copy = { ...overrides.value }
        delete copy[game.id]
        overrides.value = copy
        localStorage.setItem(STORAGE_OVERRIDES, JSON.stringify(copy))
      }
      persistCatalogSnapshot()
      return { savedToCloud: true, cover: finalPatch.cover }
    }

    // Fallback local (ROM local o sin Worker Admin)
    updateGameOverride(game.id, patch)
    return { savedToCloud: false, cover: patch.cover }
  }

  async function unlockAdmin(key) {
    const workerUrl = primaryWorkerUrl.value || remoteSources.value[0] || ''
    if (!workerUrl) {
      throw new Error('Primero conecta tu Cloudflare Worker en "Cargar ROM / R2".')
    }
    await verifyWorkerAdminKey(workerUrl, key)
    adminKey.value = key
    isAdmin.value = true
    sessionStorage.setItem(STORAGE_ADMIN_KEY, key)
    // Recarga el catálogo con privilegios Admin para ver borradores/ocultos
    rawGames.value = rawGames.value.filter((g) => g.sourceUrl !== workerUrl)
    await addRemoteSource(workerUrl, { persist: false })
  }

  function lockAdmin() {
    isAdmin.value = false
    adminKey.value = ''
    sessionStorage.removeItem(STORAGE_ADMIN_KEY)
  }

  function updateEmuPrefs(patch) {
    emuPrefs.value = { ...emuPrefs.value, ...patch }
    localStorage.setItem(STORAGE_EMU_PREFS, JSON.stringify(emuPrefs.value))
  }

  function persistCatalogSnapshot() {
    try {
      const remoteOnly = rawGames.value.filter((g) => !g.isLocal)
      localStorage.setItem(STORAGE_CATALOG_CACHE, JSON.stringify(remoteOnly))
    } catch {}
  }

  function mergeGames(newGames) {
    const existingMap = new Map(rawGames.value.map((g, i) => [g.id, i]))
    for (const item of newGames) {
      if (existingMap.has(item.id)) {
        rawGames.value[existingMap.get(item.id)] = item
      } else {
        rawGames.value.unshift(item)
      }
    }
    persistCatalogSnapshot()
  }

  async function addRemoteSource(url, { persist = true } = {}) {
    loading.value = true
    errorMsg.value = ''
    try {
      const catalog = await fetchRemoteCatalog(url, {
        adminKey: isAdmin.value ? adminKey.value : '',
      })
      if (/^https?:\/\//i.test(url)) {
        primaryWorkerUrl.value = url
      }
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
    if (primaryWorkerUrl.value === url) {
      primaryWorkerUrl.value = remoteSources.value[0] || ''
    }
    persistCatalogSnapshot()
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
      sizeBytes: file.size,
      hardwareTier: SYSTEMS[system]?.defaultTier || 1,
      vsync: 'disabled',
      defaultShader: 'disabled',
      hidden: false,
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

  // Gestión de Bóveda Offline (máx 3 juegos)
  async function refreshOfflineStatus() {
    offlineList.value = await listOfflineRoms().catch(() => [])
    const pending = await listPendingSyncStates().catch(() => [])
    pendingSyncCount.value = pending.length
  }

  async function downloadGameOffline(game) {
    downloadingOfflineId.value = game.id
    try {
      await cacheGameOffline(game)
      await refreshOfflineStatus()
    } finally {
      downloadingOfflineId.value = null
    }
  }

  async function deleteGameOffline(gameId) {
    await removeOfflineRom(gameId)
    await refreshOfflineStatus()
  }

  function launchGame(game) {
    detailGameId.value = null
    activeGameId.value = game.id
    recentIds.value = [game.id, ...recentIds.value.filter((id) => id !== game.id)].slice(0, 12)
    localStorage.setItem(STORAGE_RECENT, JSON.stringify(recentIds.value))
  }

  function closeGame() {
    activeGameId.value = null
    refreshOfflineStatus()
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
      name: 'AtlasProyect Vault',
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
        hardwareTier: g.hardwareTier || 1,
        vsync: g.vsync || 'disabled',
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
    // Escuchar estado de conexión en tiempo real
    window.addEventListener('online', () => {
      isOnline.value = true
      refreshOfflineStatus()
    })
    window.addEventListener('offline', () => {
      isOnline.value = false
    })

    // 0. Restaurar caché del catálogo inmediatamente para arranque rápido / modo offline
    const cached = safeParse(STORAGE_CATALOG_CACHE, [])
    if (Array.isArray(cached) && cached.length) {
      rawGames.value = cached
    }
    await refreshOfflineStatus()

    if (!navigator.onLine) return

    // 1. Auto-escaneo local en desarrollo
    if (import.meta.env.DEV) {
      await addRemoteSource('/roms/auto-catalog.json', { persist: false }).catch(() => {})
    }

    // 2. Catálogo por defecto vía env
    const envSource = (import.meta.env.VITE_DEFAULT_CATALOG_URL || '').trim()
    if (envSource) {
      primaryWorkerUrl.value = envSource
      await addRemoteSource(envSource, { persist: false }).catch(() => {})
    }

    // 3. Enlace compartible ?source=https://...
    const params = new URLSearchParams(window.location.search)
    const sharedSource = params.get('source')
    if (sharedSource && sharedSource !== envSource) {
      await addRemoteSource(sharedSource).catch(() => {})
    }

    // 4. Servidores guardados
    for (const url of [...remoteSources.value]) {
      if (url !== sharedSource && url !== envSource) {
        await addRemoteSource(url).catch(() => {})
      }
    }

    // 5. Revalidar sesión de Admin si existía en sessionStorage
    if (adminKey.value && (primaryWorkerUrl.value || remoteSources.value[0])) {
      await unlockAdmin(adminKey.value).catch(() => lockAdmin())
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
    primaryWorkerUrl,
    emuPrefs,
    deviceProfile,
    isOnline,
    offlineList,
    offlineGames,
    downloadingOfflineId,
    pendingSyncCount,
    maxOfflineGames: MAX_OFFLINE_GAMES,
    isAdmin,
    adminKey,
    activeGame,
    detailGame,
    editingGame,
    searchQuery,
    selectedSystem,
    onlyCompatible,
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
    saveGameAsAdmin,
    unlockAdmin,
    lockAdmin,
    updateEmuPrefs,
    addRemoteSource,
    removeRemoteSource,
    importJsonObject,
    addLocalRomFile,
    refreshOfflineStatus,
    downloadGameOffline,
    deleteGameOffline,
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
