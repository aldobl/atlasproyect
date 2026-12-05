import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  fetchRemoteCatalog,
  normalizeCatalog,
  verifyWorkerAdminKey,
  saveWorkerAdminConfig,
  uploadWorkerCover,
  uploadWorkerRom,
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
import { getRomCacheSummary, clearRomCache } from '../services/romCacheService'
import {
  listPendingSyncStates,
  markStateSynced,
  loadQuickState,
  saveQuickState,
} from '../services/saveStateService'
import {
  subscribeGlobalSources,
  saveGlobalSourcesToCloud,
  loadUserCloudLists,
  saveUserCloudLists,
  uploadCloudSaveState,
  downloadCloudSaveState,
} from '../services/firebaseService'
import { getFactorySources } from '../config/defaultSources'
import { useAuthStore } from './authStore'
import { useStatsStore } from './statsStore'
import { useLobbyStore } from './lobbyStore'
import { useStreamStore } from './streamStore'

const STORAGE_LOCAL_SOURCES = 'atlas_local_sources_v2'
const STORAGE_RECENT = 'atlas_recent_v1'
const STORAGE_FAVS = 'atlas_favorites_v1'
const STORAGE_OVERRIDES = 'atlas_overrides_v1'
const STORAGE_EMU_PREFS = 'atlas_emu_prefs_v1'
const STORAGE_CATALOG_CACHE = 'atlas_catalog_cache_v2'
const STORAGE_ADMIN_KEY = 'atlas_admin_key_session'
const STORAGE_WORKER_KEYS = 'atlas_worker_keys_session'

const DEFAULT_EMU_PREFS = {
  crtOverlay: 'light',
  shader: 'disabled',
  aspectRatio: '4:3',
  bezel: true,
  vsync: 'disabled',
  dataSource: 'cdn',
  controlMode: 'auto', // 'auto' | 'atlas' | 'native' | 'clean'
  buttonSpacing: 'wide', // 'normal' | 'wide'
  buttonSize: 'comfort', // 'compact' | 'comfort' | 'large'
  controlsOpacity: 80, // 45 | 80 | 100 (para modo horizontal flotante)
  haptics: true,
  showNativeMenu: false,
}

function safeParse(key, fallback, storage = localStorage) {
  try {
    const val = storage.getItem(key)
    return val ? JSON.parse(val) : fallback
  } catch {
    return fallback
  }
}

export const useLibraryStore = defineStore('library', () => {
  const auth = useAuthStore()
  const stats = useStatsStore()
  const lobby = useLobbyStore()
  const stream = useStreamStore()

  const rawGames = ref([])
  // Fuentes en 3 capas: Fábrica (código/env) + Globales (Firebase RTDB) + Locales del Admin
  const factorySources = ref(getFactorySources())
  const cloudSources = ref([])
  const localSources = ref(safeParse(STORAGE_LOCAL_SOURCES, []))

  const recentIds = ref(safeParse(STORAGE_RECENT, []))
  const favoriteIds = ref(safeParse(STORAGE_FAVS, []))
  const overrides = ref(safeParse(STORAGE_OVERRIDES, {}))
  const emuPrefs = ref({ ...DEFAULT_EMU_PREFS, ...safeParse(STORAGE_EMU_PREFS, {}) })

  // Hardware & red
  const deviceProfile = ref(detectDeviceProfile())
  // Si el usuario nunca tocó CRT y su equipo es Nivel 1, arrancamos en 'off' para ahorrar GPU
  if (!localStorage.getItem(STORAGE_EMU_PREFS) && deviceProfile.value.tier === 1) {
    emuPrefs.value.crtOverlay = 'off'
  }
  const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)

  // Bóveda Offline (máx 3 ROMs) y sincronización Firebase
  const offlineList = ref([])
  const browserCacheSummary = ref({ count: 0, totalBytes: 0, ids: [] })
  const downloadingOfflineId = ref(null)
  const pendingSyncCount = ref(0)
  const syncingSaves = ref(false)

  // Claves ADMIN_KEY de Cloudflare R2 (solo utilizables cuando auth.isAdmin es true)
  const adminKey = ref(sessionStorage.getItem(STORAGE_ADMIN_KEY) || '')
  const workerKeys = ref(safeParse(STORAGE_WORKER_KEYS, {}, sessionStorage))
  const workerAdminUnlocked = ref(false)

  // SEGURIDAD v0.6: El rol Admin depende EXCLUSIVAMENTE de auth.isAdmin (nunca accesible a invitados)
  const isAdmin = computed(() => auth.isAdmin)

  const activeGameId = ref(null)
  const detailGameId = ref(null)
  const editingGameId = ref(null)

  const searchQuery = ref('')
  const selectedSystem = ref('all')
  const selectedSourceId = ref('all')
  const onlyCompatible = ref(false)
  const loading = ref(false)
  const errorMsg = ref('')

  // Lista combinada de todas las fuentes configuradas (Multi-Cloudflare + JSONs)
  const allSources = computed(() => {
    const map = new Map()
    for (const s of factorySources.value) {
      map.set(s.url, { ...s, originLayer: 'factory' })
    }
    for (const s of cloudSources.value) {
      map.set(s.url, { ...s, originLayer: 'firebase' })
    }
    if (isAdmin.value) {
      for (const s of localSources.value) {
        if (!map.has(s.url)) {
          map.set(s.url, { ...s, originLayer: 'local' })
        }
      }
    }
    return Array.from(map.values())
  })

  const enabledSources = computed(() => allSources.value.filter((s) => s.enabled !== false))
  const workerSources = computed(() => enabledSources.value.filter((s) => s.type !== 'json'))

  const offlineIdsSet = computed(() => new Set(offlineList.value.map((x) => x.id)))

  const games = computed(() =>
    rawGames.value
      .filter((g) => g.isLocal || auth.canAccessCloudCatalog)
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
      const matchesSrc = selectedSourceId.value === 'all' || g.sourceId === selectedSourceId.value
      const matchesSearch =
        !q ||
        g.title.toLowerCase().includes(q) ||
        (g.genre || '').toLowerCase().includes(q) ||
        (g.system || '').toLowerCase().includes(q) ||
        (g.sourceName || '').toLowerCase().includes(q)
      return matchesSys && matchesSrc && matchesSearch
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

  const topSaloonGames = computed(() => {
    const byId = new Map(games.value.map((g) => [g.id, g]))
    return stats.gameStats
      .map((st, idx) => {
        const g = byId.get(st.gameId)
        if (!g) return null
        return {
          ...g,
          rank: idx + 1,
          statPlays: st.plays || 0,
          statSeconds: st.totalSeconds || 0,
        }
      })
      .filter(Boolean)
      .slice(0, 10)
  })

  const featuredGame = computed(
    () =>
      (isOnline.value
        ? recentGames.value[0] || favoriteGames.value[0] || games.value[0]
        : offlineGames.value[0]) || null
  )

  function getKeyForWorker(sourceUrl) {
    if (!isAdmin.value) return ''
    return workerKeys.value[sourceUrl] || adminKey.value || ''
  }

  function persistUserListsToCloud() {
    if (!auth.canAccessCloudCatalog || !isOnline.value) return
    saveUserCloudLists(auth.uid, {
      favorites: favoriteIds.value,
      recent: recentIds.value,
      playerName: auth.displayName,
    }).catch(() => {})
  }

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
    persistUserListsToCloud()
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
    if (!game.isLocal && !isAdmin.value) {
      throw new Error('Solo el Administrador puede editar juegos del catálogo.')
    }

    const targetSource = game.sourceUrl && /^https?:\/\//i.test(game.sourceUrl) ? game.sourceUrl : ''
    const key = getKeyForWorker(targetSource)

    if (isAdmin.value && targetSource && key && game.supportsWorkerAdmin !== false) {
      const finalPatch = { ...patch }
      if (coverBlob) {
        const uploadedUrl = await uploadWorkerCover(targetSource, key, game.id, coverBlob)
        finalPatch.cover = uploadedUrl
      }
      await saveWorkerAdminConfig(targetSource, key, game.id, finalPatch)

      const idx = rawGames.value.findIndex((g) => g.id === game.id && g.sourceUrl === game.sourceUrl)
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

    updateGameOverride(game.id, patch)
    return { savedToCloud: false, cover: patch.cover }
  }

  async function uploadRomToWorker({ workerUrl, system, file, title = '', hidden = false, coverBlob = null, onProgress = null }) {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede subir ROMs a R2.')
    const key = getKeyForWorker(workerUrl)
    if (!key) throw new Error('Desbloquea primero tu ADMIN_KEY en la pestaña "Clave R2".')

    const result = await uploadWorkerRom(workerUrl, key, { system, file, onProgress })

    // Si el Admin definió título personalizado, borrador o carátula al subir, los publicamos al tiro
    if (system !== 'bios' && (title.trim() || hidden || coverBlob)) {
      const patch = {}
      if (title.trim()) patch.title = title.trim()
      if (hidden) patch.hidden = true
      if (coverBlob) {
        patch.cover = await uploadWorkerCover(workerUrl, key, result.gameId, coverBlob)
      }
      await saveWorkerAdminConfig(workerUrl, key, result.gameId, patch)
    }

    await reloadAllRemoteSources()
    return result
  }

  async function unlockWorkerAdmin(key, specificUrl = '') {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede usar claves R2.')
    const targets = specificUrl
      ? [specificUrl]
      : workerSources.value.map((s) => s.url)

    if (!targets.length) {
      throw new Error('Primero agrega al menos un Cloudflare Worker en "Fuentes R2 / JSON".')
    }

    let unlockedCount = 0
    let lastError = 'Clave de administrador incorrecta.'
    const updatedMap = { ...workerKeys.value }

    for (const url of targets) {
      try {
        await verifyWorkerAdminKey(url, key)
        updatedMap[url] = key
        unlockedCount++
      } catch (err) {
        lastError = err.message
      }
    }

    if (unlockedCount === 0) {
      throw new Error(lastError)
    }

    if (!specificUrl) {
      adminKey.value = key
      sessionStorage.setItem(STORAGE_ADMIN_KEY, key)
    }
    workerKeys.value = updatedMap
    sessionStorage.setItem(STORAGE_WORKER_KEYS, JSON.stringify(updatedMap))
    workerAdminUnlocked.value = true

    await reloadAllRemoteSources()
    return unlockedCount
  }

  function lockWorkerAdmin() {
    workerAdminUnlocked.value = false
    adminKey.value = ''
    workerKeys.value = {}
    sessionStorage.removeItem(STORAGE_ADMIN_KEY)
    sessionStorage.removeItem(STORAGE_WORKER_KEYS)
  }

  // ---------- GESTIÓN MULTI-CLOUDFLARE Y JSONS (SOLO ADMIN) ----------
  async function addSource({ name, url, type = 'worker', tag = '', saveGlobally = true }) {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede agregar fuentes.')
    const cleanUrl = url.trim()
    if (!cleanUrl) throw new Error('Ingresa una URL válida con https://')

    const detectedType = type || (cleanUrl.toLowerCase().endsWith('.json') ? 'json' : 'worker')
    const newEntry = {
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name?.trim() || (detectedType === 'json' ? 'Catálogo JSON' : 'Bóveda Cloudflare R2'),
      url: cleanUrl,
      type: detectedType,
      tag: tag?.trim() || '',
      enabled: true,
      addedAt: Date.now(),
    }

    const catalog = await fetchRemoteCatalog(newEntry, { adminKey: getKeyForWorker(cleanUrl) })
    if (!name?.trim() && catalog.name) {
      newEntry.name = catalog.name
    }

    if (saveGlobally && auth.firebaseReady && auth.isAdmin) {
      const updated = [...cloudSources.value.filter((s) => s.url !== cleanUrl), newEntry]
      await saveGlobalSourcesToCloud(updated)
      cloudSources.value = updated
    } else {
      const updated = [...localSources.value.filter((s) => s.url !== cleanUrl), newEntry]
      localSources.value = updated
      localStorage.setItem(STORAGE_LOCAL_SOURCES, JSON.stringify(updated))
    }

    mergeGamesForSource(catalog.games, cleanUrl)
    return { entry: newEntry, count: catalog.games.length }
  }

  async function removeSource(source) {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede eliminar fuentes.')
    if (source.originLayer === 'firebase' && auth.firebaseReady) {
      const updated = cloudSources.value.filter((s) => s.url !== source.url)
      await saveGlobalSourcesToCloud(updated)
      cloudSources.value = updated
    } else {
      const updated = localSources.value.filter((s) => s.url !== source.url)
      localSources.value = updated
      localStorage.setItem(STORAGE_LOCAL_SOURCES, JSON.stringify(updated))
    }
    rawGames.value = rawGames.value.filter((g) => g.sourceUrl !== source.url)
    persistCatalogSnapshot()
  }

  async function toggleSourceEnabled(source) {
    if (!isAdmin.value) return
    const nextState = source.enabled === false
    if (source.originLayer === 'firebase' && auth.firebaseReady) {
      const updated = cloudSources.value.map((s) =>
        s.url === source.url ? { ...s, enabled: nextState } : s
      )
      await saveGlobalSourcesToCloud(updated)
      cloudSources.value = updated
    } else if (source.originLayer === 'local') {
      const updated = localSources.value.map((s) =>
        s.url === source.url ? { ...s, enabled: nextState } : s
      )
      localSources.value = updated
      localStorage.setItem(STORAGE_LOCAL_SOURCES, JSON.stringify(updated))
    }
    await reloadAllRemoteSources()
  }

  function updateEmuPrefs(patch) {
    emuPrefs.value = { ...emuPrefs.value, ...patch }
    localStorage.setItem(STORAGE_EMU_PREFS, JSON.stringify(emuPrefs.value))
  }

  function persistCatalogSnapshot() {
    if (!auth.canAccessCloudCatalog) return
    try {
      const remoteOnly = rawGames.value.filter((g) => !g.isLocal)
      localStorage.setItem(STORAGE_CATALOG_CACHE, JSON.stringify(remoteOnly))
    } catch {}
  }

  function clearCloudCatalogMemory() {
    rawGames.value = rawGames.value.filter((g) => g.isLocal)
    cloudSources.value = []
    selectedSourceId.value = 'all'
    lockWorkerAdmin()
    try {
      localStorage.removeItem(STORAGE_CATALOG_CACHE)
    } catch {}
  }

  function mergeGamesForSource(newGames, sourceUrl) {
    const keepOther = rawGames.value.filter((g) => g.sourceUrl !== sourceUrl)
    rawGames.value = [...newGames, ...keepOther]
    persistCatalogSnapshot()
  }

  async function reloadAllRemoteSources() {
    if (!auth.canAccessCloudCatalog) {
      rawGames.value = rawGames.value.filter((g) => g.isLocal)
      return
    }
    if (!navigator.onLine) return

    loading.value = true
    errorMsg.value = ''
    try {
      const localOnly = rawGames.value.filter((g) => g.isLocal)
      const fetchedBatches = []

      if (import.meta.env.DEV) {
        try {
          const devCat = await fetchRemoteCatalog({
            id: 'dev-local',
            name: 'Carpeta Local',
            url: '/roms/auto-catalog.json',
            tag: 'Dev',
          })
          fetchedBatches.push(...devCat.games)
        } catch {}
      }

      const results = await Promise.allSettled(
        enabledSources.value.map((src) =>
          fetchRemoteCatalog(src, { adminKey: getKeyForWorker(src.url) })
        )
      )

      for (const res of results) {
        if (res.status === 'fulfilled') {
          fetchedBatches.push(...res.value.games)
        }
      }

      rawGames.value = [...localOnly, ...fetchedBatches]
      persistCatalogSnapshot()
    } finally {
      loading.value = false
    }
  }

  function importJsonObject(jsonObj, label = 'Lista JSON Importada') {
    const catalog = normalizeCatalog(jsonObj, {
      id: `json-${Date.now()}`,
      name: jsonObj.name || label,
      url: `json-local-${Date.now()}`,
      tag: 'JSON',
    })
    rawGames.value = [...catalog.games, ...rawGames.value]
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
      genre: 'Mi ROM',
      description: 'Cargada directamente desde tu dispositivo en esta sesión.',
      sizeBytes: file.size,
      hardwareTier: SYSTEMS[system]?.defaultTier || 1,
      vsync: 'disabled',
      defaultShader: 'disabled',
      hidden: false,
      sourceName: 'Mi Dispositivo',
      sourceTag: 'Local',
      sourceId: 'local',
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

  // ---------- BÓVEDA OFFLINE + SINCRONIZACIÓN DE PARTIDAS CON FIREBASE ----------
  async function refreshOfflineStatus() {
    offlineList.value = await listOfflineRoms().catch(() => [])
    browserCacheSummary.value = await getRomCacheSummary().catch(() => ({ count: 0, totalBytes: 0, ids: [] }))
    const pending = await listPendingSyncStates().catch(() => [])
    pendingSyncCount.value = pending.length
  }

  async function clearBrowserRomCache() {
    await clearRomCache()
    await refreshOfflineStatus()
  }

  async function syncPendingSavesToCloud() {
    if (!auth.canAccessCloudCatalog || !isOnline.value || syncingSaves.value) return 0
    syncingSaves.value = true
    let uploaded = 0
    try {
      const pending = await listPendingSyncStates()
      for (const item of pending) {
        try {
          await uploadCloudSaveState(auth.uid, item.id, item.state, item.updatedAt)
          await markStateSynced(item.id)
          uploaded++
        } catch {}
      }
      await refreshOfflineStatus()
      return uploaded
    } finally {
      syncingSaves.value = false
    }
  }

  async function saveGameQuickState(gameId, stateBytes) {
    const now = Date.now()
    let synced = false
    let note = 'Partida guardada en dispositivo'

    if (auth.canAccessCloudCatalog && isOnline.value) {
      try {
        await uploadCloudSaveState(auth.uid, gameId, stateBytes, now)
        synced = true
        note = 'Partida guardada en la nube (Firebase)'
      } catch (err) {
        note = err.message || 'Guardado local (pendiente de sincronizar)'
      }
    } else if (!isOnline.value) {
      note = 'Guardado Offline (se sincronizará al volver la red)'
    }

    await saveQuickState(gameId, stateBytes, { synced, updatedAt: now })
    await refreshOfflineStatus()
    return { synced, note }
  }

  async function loadBestQuickState(gameId) {
    const localRec = await loadQuickState(gameId).catch(() => null)
    let cloudRec = null
    if (auth.canAccessCloudCatalog && isOnline.value) {
      cloudRec = await downloadCloudSaveState(auth.uid, gameId).catch(() => null)
    }

    if (cloudRec && (!localRec || cloudRec.updatedAt > (localRec.updatedAt || 0))) {
      await saveQuickState(gameId, cloudRec.state, { synced: true, updatedAt: cloudRec.updatedAt }).catch(() => {})
      return { ...cloudRec, fromCloud: true }
    }
    return localRec ? { ...localRec, fromCloud: false } : null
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
    persistUserListsToCloud()
    auth.reportPlayingGame(game)
  }

  function closeGame() {
    activeGameId.value = null
    auth.reportPlayingGame(null)
    refreshOfflineStatus()
  }

  function openDetail(game) {
    detailGameId.value = game.id
  }

  function closeDetail() {
    detailGameId.value = null
  }

  function openEdit(game) {
    if (!game.isLocal && !isAdmin.value) return
    editingGameId.value = game.id
  }

  function closeEdit() {
    editingGameId.value = null
  }

  function exportCatalogJson() {
    const payload = {
      name: 'AtlasProyect Backup',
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

  let unsubSources = null

  async function activateAuthorizedCloudSession(fbUser) {
    // 1. Restaurar caché para arranque instantáneo (especialmente útil si está offline)
    const cached = safeParse(STORAGE_CATALOG_CACHE, [])
    if (Array.isArray(cached) && cached.length && rawGames.value.filter((g) => !g.isLocal).length === 0) {
      rawGames.value = [...rawGames.value.filter((g) => g.isLocal), ...cached]
    }

    // 2. Suscribir a los Workers globales en Firebase en tiempo real (cargan solos en el Hub)
    if (auth.firebaseReady && !unsubSources) {
      unsubSources = subscribeGlobalSources((list) => {
        cloudSources.value = list
        reloadAllRemoteSources()
      })
    }

    // 3. Cargar inmediatamente fuentes de fábrica + locales
    await reloadAllRemoteSources()

    // 4. Sincronizar listas y partidas pendientes
    if (fbUser && isOnline.value) {
      const cloudLists = await loadUserCloudLists(fbUser.uid).catch(() => null)
      if (cloudLists) {
        if (Array.isArray(cloudLists.favorites)) {
          const mergedFavs = Array.from(new Set([...cloudLists.favorites, ...favoriteIds.value]))
          favoriteIds.value = mergedFavs
          localStorage.setItem(STORAGE_FAVS, JSON.stringify(mergedFavs))
        }
        if (Array.isArray(cloudLists.recent)) {
          const mergedRec = Array.from(new Set([...cloudLists.recent, ...recentIds.value])).slice(0, 12)
          recentIds.value = mergedRec
          localStorage.setItem(STORAGE_RECENT, JSON.stringify(mergedRec))
        }
      }
      await syncPendingSavesToCloud()
    }

    // 5. Revalidar clave Admin de R2 si el Admin ya la había ingresado en esta sesión
    if (auth.isAdmin && adminKey.value && workerSources.value.length && !workerAdminUnlocked.value) {
      await unlockWorkerAdmin(adminKey.value).catch(() => lockWorkerAdmin())
    }
  }

  async function initLibrary() {
    window.addEventListener('online', () => {
      isOnline.value = true
      if (auth.canAccessCloudCatalog) {
        reloadAllRemoteSources()
        syncPendingSavesToCloud()
      }
    })
    window.addEventListener('offline', () => {
      isOnline.value = false
    })

    await refreshOfflineStatus()

    // Escucha cambios de sesión y aprobación en tiempo real
    auth.initAuth(async ({ user: fbUser, canAccess }) => {
      if (canAccess && fbUser) {
        stats.startStats()
        lobby.startMultiplayer()
        stream.startStreamWatcher()
        await activateAuthorizedCloudSession(fbUser)
      } else {
        stats.stopStats()
        lobby.stopMultiplayer()
        stream.stopStreamWatcher()
        if (unsubSources) {
          unsubSources()
          unsubSources = null
        }
        clearCloudCatalogMemory()
      }
    })
  }

  function getShareableLink(sourceUrl) {
    const url = new URL(window.location.href)
    if (sourceUrl) url.searchParams.set('source', sourceUrl)
    return url.toString()
  }

  return {
    games,
    allSources,
    enabledSources,
    workerSources,
    emuPrefs,
    deviceProfile,
    isOnline,
    offlineList,
    offlineGames,
    browserCacheSummary,
    downloadingOfflineId,
    pendingSyncCount,
    syncingSaves,
    maxOfflineGames: MAX_OFFLINE_GAMES,
    isAdmin,
    workerAdminUnlocked,
    adminKey,
    workerKeys,
    activeGame,
    detailGame,
    editingGame,
    searchQuery,
    selectedSystem,
    selectedSourceId,
    onlyCompatible,
    loading,
    errorMsg,
    filteredGames,
    gamesBySystem,
    recentGames,
    favoriteGames,
    topSaloonGames,
    featuredGame,
    isFavorite,
    toggleFavorite,
    updateGameOverride,
    saveGameAsAdmin,
    uploadRomToWorker,
    unlockWorkerAdmin,
    lockWorkerAdmin,
    addSource,
    removeSource,
    toggleSourceEnabled,
    reloadAllRemoteSources,
    updateEmuPrefs,
    importJsonObject,
    addLocalRomFile,
    refreshOfflineStatus,
    syncPendingSavesToCloud,
    saveGameQuickState,
    loadBestQuickState,
    downloadGameOffline,
    deleteGameOffline,
    clearBrowserRomCache,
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
