/**
 * Bóveda Offline en IndexedDB (Máximo 3 juegos guardados por 7 días)
 * Permite jugar sin conexión a internet y luego sincronizar las partidas cuando vuelva la red.
 */
const DB_NAME = 'atlas_proyect_offline_roms_v1'
const STORE_NAME = 'roms'

export const MAX_OFFLINE_GAMES = 3
export const OFFLINE_TTL_DAYS = 7
const TTL_MS = OFFLINE_TTL_DAYS * 24 * 60 * 60 * 1000

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function listOfflineRoms() {
  const db = await openDb()
  const now = Date.now()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    const req = store.getAll()
    req.onsuccess = () => {
      const valid = []
      for (const item of req.result || []) {
        if (item.expiresAt && item.expiresAt < now) {
          store.delete(item.id)
        } else {
          valid.push({
            id: item.id,
            title: item.title,
            system: item.system,
            fileName: item.fileName,
            sizeBytes: item.sizeBytes || 0,
            savedAt: item.savedAt,
            expiresAt: item.expiresAt,
          })
        }
      }
      resolve(valid)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function getOfflineRomRecord(gameId) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(gameId)
    req.onsuccess = () => {
      const item = req.result
      if (!item) return resolve(null)
      if (item.expiresAt && item.expiresAt < Date.now()) return resolve(null)
      resolve(item)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function cacheGameOffline(game) {
  const existing = await listOfflineRoms()
  const alreadySaved = existing.some((x) => x.id === game.id)
  if (!alreadySaved && existing.length >= MAX_OFFLINE_GAMES) {
    throw new Error(`Límite alcanzado: solo puedes guardar ${MAX_OFFLINE_GAMES} juegos offline a la vez.`)
  }

  const romRes = await fetch(game.romUrl)
  if (!romRes.ok) throw new Error(`No se pudo descargar la ROM (HTTP ${romRes.status})`)
  const romBlob = await romRes.blob()

  let biosBlob = null
  if (game.biosUrl) {
    const biosRes = await fetch(game.biosUrl)
    if (biosRes.ok) biosBlob = await biosRes.blob()
  }

  const now = Date.now()
  const record = {
    id: game.id,
    title: game.title,
    system: game.system,
    fileName: game.fileName || '',
    romBlob,
    biosBlob,
    sizeBytes: romBlob.size + (biosBlob?.size || 0),
    savedAt: now,
    expiresAt: now + TTL_MS,
  }

  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => resolve(record)
    tx.onerror = () => reject(tx.error)
  })
}

export async function removeOfflineRom(gameId) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(gameId)
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

export function formatBytes(bytes = 0) {
  if (!bytes) return '0 MB'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
