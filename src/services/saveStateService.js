const DB_NAME = 'atlas_proyect_states_v1'
const STORE_NAME = 'states'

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

export async function saveQuickState(gameId, stateBytes, { synced = false, updatedAt = Date.now() } = {}) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put({
      id: gameId,
      state: stateBytes,
      synced,
      updatedAt,
    })
    tx.oncomplete = () => resolve(true)
    tx.onerror = () => reject(tx.error)
  })
}

export async function loadQuickState(gameId) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).get(gameId)
    req.onsuccess = () => resolve(req.result || null)
    req.onerror = () => reject(req.error)
  })
}

export async function listPendingSyncStates() {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).getAll()
    req.onsuccess = () => {
      const items = req.result || []
      resolve(items.filter((i) => !i.synced && i.state))
    }
    req.onerror = () => reject(req.error)
  })
}

export async function markStateSynced(gameId) {
  const existing = await loadQuickState(gameId)
  if (!existing) return
  await saveQuickState(gameId, existing.state, { synced: true, updatedAt: existing.updatedAt })
}
