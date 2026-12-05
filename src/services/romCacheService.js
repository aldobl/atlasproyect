const DB_NAME = 'atlas_proyect_rom_cache_v1'
const STORE_NAME = 'cached_roms'

export const MAX_CACHE_ITEMS = 15
export const MAX_CACHE_BYTES = 150 * 1024 * 1024 // 150 MB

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

export async function getCachedRom(gameId, expectedUrl = '') {
  if (!gameId) return null
  try {
    const db = await openDb()
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(gameId)
      req.onsuccess = () => resolve(req.result || null)
      req.onerror = () => reject(req.error)
    })
    if (!record?.romBlob) return null
    if (expectedUrl && record.romUrl && record.romUrl !== expectedUrl) {
      return null
    }
    // Actualiza lastUsedAt en segundo plano (política LRU)
    const txW = db.transaction(STORE_NAME, 'readwrite')
    txW.objectStore(STORE_NAME).put({ ...record, lastUsedAt: Date.now() })
    return record
  } catch {
    return null
  }
}

export async function putCachedRom({ id, title, system, fileName, romUrl, romBlob, biosBlob = null }) {
  if (!id || !romBlob) return false
  const sizeBytes = romBlob.size + (biosBlob?.size || 0)
  // No cachear ISOs gigantes que superen el límite completo
  if (sizeBytes > MAX_CACHE_BYTES * 0.85) return false

  try {
    const db = await openDb()
    const now = Date.now()
    const entry = {
      id,
      title: title || id,
      system: system || 'arcade',
      fileName: fileName || '',
      romUrl: romUrl || '',
      romBlob,
      biosBlob,
      sizeBytes,
      cachedAt: now,
      lastUsedAt: now,
    }

    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(entry)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => reject(tx.error)
    })

    await enforceCacheLimits(db)
    return true
  } catch {
    return false
  }
}

async function enforceCacheLimits(db) {
  const all = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).getAll()
    req.onsuccess = () => resolve(req.result || [])
    req.onerror = () => reject(req.error)
  })

  // Ordenar del más recientemente usado al más antiguo
  all.sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0))

  let totalBytes = 0
  const toDelete = []
  for (let i = 0; i < all.length; i++) {
    const item = all[i]
    const sz = item.sizeBytes || 0
    if (i >= MAX_CACHE_ITEMS || totalBytes + sz > MAX_CACHE_BYTES) {
      toDelete.push(item.id)
    } else {
      totalBytes += sz
    }
  }

  if (!toDelete.length) return
  await new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    for (const id of toDelete) store.delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
}

export async function getRomCacheSummary() {
  try {
    const db = await openDb()
    const all = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () => resolve(req.result || [])
      req.onerror = () => reject(req.error)
    })
    const totalBytes = all.reduce((acc, item) => acc + (item.sizeBytes || 0), 0)
    return {
      count: all.length,
      totalBytes,
      ids: all.map((x) => x.id),
    }
  } catch {
    return { count: 0, totalBytes: 0, ids: [] }
  }
}

export async function clearRomCache() {
  try {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => reject(tx.error)
    })
    return true
  } catch {
    return false
  }
}
