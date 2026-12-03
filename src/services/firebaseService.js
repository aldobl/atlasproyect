import { initializeApp, getApps } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import { getDatabase, ref as dbRef, get, set, onValue } from 'firebase/database'
import { firebaseConfig, isFirebaseConfigured } from '../config/firebaseConfig'

let appInstance = null
let authInstance = null
let dbInstance = null

export function ensureFirebase() {
  if (!isFirebaseConfigured()) return { ready: false, auth: null, db: null }
  if (!appInstance) {
    appInstance = getApps().length ? getApps()[0] : initializeApp(firebaseConfig)
    authInstance = getAuth(appInstance)
    dbInstance = getDatabase(appInstance)
  }
  return { ready: true, auth: authInstance, db: dbInstance }
}

export function sanitizeDbKey(raw = '') {
  return String(raw).replace(/[.#$\[\]/]/g, '_') || 'item'
}

function uint8ToBase64(bytes) {
  let binary = ''
  const chunk = 8192
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk)
    binary += String.fromCharCode.apply(null, slice)
  }
  return btoa(binary)
}

function base64ToUint8(b64) {
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

// ---------- AUTH ----------
export function subscribeAuth(callback) {
  const { ready, auth } = ensureFirebase()
  if (!ready) {
    callback(null)
    return () => {}
  }
  return onAuthStateChanged(auth, callback)
}

export async function loginWithGoogle() {
  const { ready, auth } = ensureFirebase()
  if (!ready) throw new Error('Firebase aún no está configurado en src/config/firebaseConfig.js')
  const provider = new GoogleAuthProvider()
  const cred = await signInWithPopup(auth, provider)
  return cred.user
}

export async function loginWithEmail(email, password) {
  const { ready, auth } = ensureFirebase()
  if (!ready) throw new Error('Firebase aún no está configurado en src/config/firebaseConfig.js')
  const cred = await signInWithEmailAndPassword(auth, email, password)
  return cred.user
}

export async function registerWithEmail(email, password, displayName = '') {
  const { ready, auth } = ensureFirebase()
  if (!ready) throw new Error('Firebase aún no está configurado en src/config/firebaseConfig.js')
  const cred = await createUserWithEmailAndPassword(auth, email, password)
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() })
  }
  return cred.user
}

export async function logoutFirebase() {
  const { ready, auth } = ensureFirebase()
  if (!ready) return
  await signOut(auth)
}

// ---------- FUENTES GLOBALES MULTI-CLOUDFLARE / JSON (ADMINISTRADOR) ----------
export function subscribeGlobalSources(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  const sourcesRef = dbRef(db, 'platform/sources')
  return onValue(
    sourcesRef,
    (snap) => {
      const val = snap.val()
      const list = Array.isArray(val) ? val.filter(Boolean) : val ? Object.values(val) : []
      callback(list)
    },
    () => {
      callback([])
    }
  )
}

export async function saveGlobalSourcesToCloud(sources) {
  const { ready, db } = ensureFirebase()
  if (!ready) throw new Error('Firebase no está configurado.')
  const clean = sources.map((s) => ({
    id: s.id,
    name: s.name || 'Bóveda R2',
    url: s.url,
    type: s.type || 'worker',
    tag: s.tag || '',
    enabled: s.enabled !== false,
    addedAt: s.addedAt || Date.now(),
  }))
  await set(dbRef(db, 'platform/sources'), clean)
}

// ---------- PERFIL, FAVORITOS Y RECIENTES POR USUARIO ----------
export async function loadUserCloudLists(uid) {
  const { ready, db } = ensureFirebase()
  if (!ready || !uid) return null
  const snap = await get(dbRef(db, `users/${uid}/lists`))
  return snap.exists() ? snap.val() : null
}

export async function saveUserCloudLists(uid, { favorites = [], recent = [], playerName = '' }) {
  const { ready, db } = ensureFirebase()
  if (!ready || !uid) return
  await set(dbRef(db, `users/${uid}/lists`), {
    favorites,
    recent,
    playerName,
    updatedAt: Date.now(),
  })
}

// ---------- GUARDADOS EN LA NUBE (SAVE STATES) ----------
const MAX_CLOUD_SAVE_BYTES = 3.5 * 1024 * 1024 // 3.5 MB (cubre NES/SNES/GBA/Arcade/Genesis)

export async function uploadCloudSaveState(uid, gameId, stateBytes, updatedAt = Date.now()) {
  const { ready, db } = ensureFirebase()
  if (!ready || !uid) return false
  const bytes = stateBytes instanceof Uint8Array ? stateBytes : new Uint8Array(stateBytes)
  if (bytes.byteLength > MAX_CLOUD_SAVE_BYTES) {
    throw new Error('Partida demasiado grande para sincronización en la nube (>3.5 MB). Quedó guardada en local.')
  }
  const key = sanitizeDbKey(gameId)
  await set(dbRef(db, `users/${uid}/saves/${key}`), {
    gameId,
    updatedAt,
    sizeBytes: bytes.byteLength,
    stateBase64: uint8ToBase64(bytes),
  })
  return true
}

export async function downloadCloudSaveState(uid, gameId) {
  const { ready, db } = ensureFirebase()
  if (!ready || !uid) return null
  const key = sanitizeDbKey(gameId)
  const snap = await get(dbRef(db, `users/${uid}/saves/${key}`))
  if (!snap.exists()) return null
  const data = snap.val()
  if (!data?.stateBase64) return null
  return {
    id: gameId,
    updatedAt: data.updatedAt || 0,
    sizeBytes: data.sizeBytes || 0,
    state: base64ToUint8(data.stateBase64),
  }
}
