import { initializeApp, getApps } from 'firebase/app'
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import {
  getDatabase,
  ref as dbRef,
  get,
  set,
  update,
  remove,
  onValue,
  onDisconnect,
  serverTimestamp,
  runTransaction,
  push,
} from 'firebase/database'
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
    // Garantiza persistencia local entre recargas y cierres de navegador/PWA
    setPersistence(authInstance, browserLocalPersistence).catch(() => {})
  }
  return { ready: true, auth: authInstance, db: dbInstance }
}

export function sanitizeDbKey(raw = '') {
  return String(raw).replace(/[.#$\[\]/]/g, '_') || 'item'
}

export function sanitizeEmailKey(email = '') {
  return String(email)
    .trim()
    .toLowerCase()
    .replace(/@/g, '_at_')
    .replace(/[.#$\[\]/]/g, '_')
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
  const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password)
  return cred.user
}

export async function registerWithEmail(email, password, displayName = '') {
  const { ready, auth } = ensureFirebase()
  if (!ready) throw new Error('Firebase aún no está configurado en src/config/firebaseConfig.js')
  const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password)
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

// ---------- PRESENCIA EN VIVO Y ÚLTIMA CONEXIÓN (LOBBY ADMIN) ----------
let unsubConnected = null
let activePresenceUid = null

export function startPresenceTracking(userInfo, { role = 'player', device = '' } = {}) {
  const { ready, db } = ensureFirebase()
  if (!ready || !userInfo?.uid) return () => {}

  stopPresenceTracking(false)
  activePresenceUid = userInfo.uid

  const presenceRef = dbRef(db, `presence/${userInfo.uid}`)
  const connectedRef = dbRef(db, '.info/connected')

  unsubConnected = onValue(connectedRef, (snap) => {
    if (snap.val() !== true) return

    const offlinePayload = {
      online: false,
      currentGame: null,
      lastSeen: serverTimestamp(),
    }

    onDisconnect(presenceRef)
      .update(offlinePayload)
      .then(() => {
        set(presenceRef, {
          uid: userInfo.uid,
          email: (userInfo.email || '').toLowerCase(),
          displayName: userInfo.displayName || (userInfo.email || '').split('@')[0] || 'Jugador',
          photoURL: userInfo.photoURL || '',
          role,
          device,
          online: true,
          currentGame: null,
          lastSeen: serverTimestamp(),
        }).catch(() => {})
      })
      .catch(() => {})
  })

  return () => stopPresenceTracking(true)
}

export async function updatePresenceGame(uid, game = null) {
  const { ready, db } = ensureFirebase()
  if (!ready || !uid) return
  try {
    await update(dbRef(db, `presence/${uid}`), {
      online: true,
      currentGame: game
        ? { id: game.id, title: game.title, system: game.system || 'arcade' }
        : null,
      lastSeen: serverTimestamp(),
    })
  } catch {}
}

export async function stopPresenceTracking(markOffline = true) {
  const { ready, db } = ensureFirebase()
  if (unsubConnected) {
    unsubConnected()
    unsubConnected = null
  }
  const uidToClose = activePresenceUid
  activePresenceUid = null
  if (markOffline && ready && uidToClose) {
    try {
      await update(dbRef(db, `presence/${uidToClose}`), {
        online: false,
        currentGame: null,
        lastSeen: serverTimestamp(),
      })
    } catch {}
  }
}

export function subscribeAllPresence(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'presence'),
    (snap) => {
      const val = snap.val()
      const list = val ? Object.values(val).filter(Boolean) : []
      list.sort((a, b) => {
        if (Boolean(a.online) !== Boolean(b.online)) return a.online ? -1 : 1
        return (Number(b.lastSeen) || 0) - (Number(a.lastSeen) || 0)
      })
      callback(list)
    },
    () => callback([])
  )
}

// ---------- CONTROL DE ACCESO: WHITELIST Y SOLICITUDES ----------
export async function checkEmailPreAuthorized(email) {
  const { ready, db } = ensureFirebase()
  if (!ready || !email) return false
  const key = sanitizeEmailKey(email)
  try {
    const snap = await get(dbRef(db, `access/allowedEmails/${key}`))
    return snap.exists() && snap.val()?.allowed === true
  } catch {
    return false
  }
}

export async function loadMyAccessRecord(uid) {
  const { ready, db } = ensureFirebase()
  if (!ready || !uid) return null
  const snap = await get(dbRef(db, `access/users/${uid}`))
  return snap.exists() ? snap.val() : null
}

export function subscribeMyAccessRecord(uid, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !uid) {
    callback(null)
    return () => {}
  }
  return onValue(
    dbRef(db, `access/users/${uid}`),
    (snap) => callback(snap.exists() ? snap.val() : null),
    () => callback(null)
  )
}

export async function registerUserAccessRecord(fbUser, { status = 'pending', note = '' } = {}) {
  const { ready, db } = ensureFirebase()
  if (!ready || !fbUser?.uid) throw new Error('Firebase no inicializado.')
  const email = (fbUser.email || '').trim().toLowerCase()
  const emailKey = sanitizeEmailKey(email)
  const payload = {
    uid: fbUser.uid,
    email,
    emailKey,
    displayName: fbUser.displayName || email.split('@')[0] || 'Jugador',
    photoURL: fbUser.photoURL || '',
    status,
    note: note.trim(),
    requestedAt: Date.now(),
    updatedAt: Date.now(),
  }
  await set(dbRef(db, `access/users/${fbUser.uid}`), payload)
  return payload
}

export function subscribeAllAccessUsers(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'access/users'),
    (snap) => {
      const val = snap.val()
      const list = val ? Object.values(val).filter(Boolean) : []
      list.sort((a, b) => (b.requestedAt || 0) - (a.requestedAt || 0))
      callback(list)
    },
    () => callback([])
  )
}

export async function setUserAccessStatus(targetUid, status) {
  const { ready, db } = ensureFirebase()
  if (!ready || !targetUid) throw new Error('Firebase no inicializado.')
  await update(dbRef(db, `access/users/${targetUid}`), {
    status,
    updatedAt: Date.now(),
  })
}

export async function removeUserAccessRecord(targetUid) {
  const { ready, db } = ensureFirebase()
  if (!ready || !targetUid) return
  await remove(dbRef(db, `access/users/${targetUid}`))
}

export function subscribeAllowedEmails(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'access/allowedEmails'),
    (snap) => {
      const val = snap.val()
      const list = val ? Object.values(val).filter(Boolean) : []
      list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
      callback(list)
    },
    () => callback([])
  )
}

export async function addAllowedEmailToCloud(rawEmail, { invitedBy = '', note = '' } = {}) {
  const { ready, db } = ensureFirebase()
  if (!ready) throw new Error('Firebase no inicializado.')
  const email = rawEmail.trim().toLowerCase()
  if (!email || !email.includes('@')) throw new Error('Ingresa un correo electrónico válido.')
  const key = sanitizeEmailKey(email)

  await set(dbRef(db, `access/allowedEmails/${key}`), {
    email,
    emailKey: key,
    allowed: true,
    invitedBy,
    note: note.trim(),
    addedAt: Date.now(),
  })

  try {
    const usersSnap = await get(dbRef(db, 'access/users'))
    if (usersSnap.exists()) {
      const all = usersSnap.val()
      for (const [uid, rec] of Object.entries(all)) {
        if ((rec?.email || '').toLowerCase() === email && rec?.status !== 'approved') {
          await update(dbRef(db, `access/users/${uid}`), {
            status: 'approved',
            updatedAt: Date.now(),
          })
        }
      }
    }
  } catch {}
}

export async function removeAllowedEmailFromCloud(rawEmail) {
  const { ready, db } = ensureFirebase()
  if (!ready) return
  const key = sanitizeEmailKey(rawEmail)
  await remove(dbRef(db, `access/allowedEmails/${key}`))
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
    () => callback([])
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
const MAX_CLOUD_SAVE_BYTES = 3.5 * 1024 * 1024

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


// ---------- CONFIGURACIÓN GLOBAL DE PLATAFORMA (ej: Servidor Netplay WebRTC) ----------
export function subscribePlatformSettings(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback({})
    return () => {}
  }
  return onValue(
    dbRef(db, 'platform/settings'),
    (snap) => callback(snap.exists() ? snap.val() : {}),
    () => callback({})
  )
}

export async function savePlatformSettingsToCloud(patch) {
  const { ready, db } = ensureFirebase()
  if (!ready) throw new Error('Firebase no está configurado.')
  await update(dbRef(db, 'platform/settings'), {
    ...patch,
    updatedAt: Date.now(),
  })
}

// ---------- ESTADÍSTICAS Y RANKING DEL SALÓN ----------
export async function recordGameStatInCloud({ game, addPlays = 0, addSeconds = 0 }) {
  const { ready, db } = ensureFirebase()
  if (!ready || !game?.id) return
  const key = sanitizeDbKey(game.id)
  const gameRef = dbRef(db, `stats/games/${key}`)
  try {
    await runTransaction(gameRef, (curr) => {
      const base = curr && typeof curr === 'object' ? curr : {}
      return {
        gameId: game.id,
        title: game.title || base.title || 'Sin título',
        system: game.system || base.system || 'arcade',
        cover: game.cover || base.cover || '',
        plays: (Number(base.plays) || 0) + addPlays,
        totalSeconds: (Number(base.totalSeconds) || 0) + Math.max(0, Math.round(addSeconds)),
        lastPlayedAt: Date.now(),
      }
    })
  } catch {}
}

export async function recordUserStatInCloud({ user, game, addPlays = 0, addSeconds = 0 }) {
  const { ready, db } = ensureFirebase()
  if (!ready || !user?.uid) return
  const userRef = dbRef(db, `stats/users/${user.uid}`)
  try {
    await runTransaction(userRef, (curr) => {
      const base = curr && typeof curr === 'object' ? curr : {}
      const sysCounts = { ...(base.systems || {}) }
      if (game?.system && addPlays > 0) {
        sysCounts[game.system] = (Number(sysCounts[game.system]) || 0) + addPlays
      }
      let favoriteSystem = base.favoriteSystem || game?.system || 'arcade'
      let maxCount = 0
      for (const [sys, cnt] of Object.entries(sysCounts)) {
        if (cnt > maxCount) {
          maxCount = cnt
          favoriteSystem = sys
        }
      }
      return {
        uid: user.uid,
        displayName: user.displayName || base.displayName || 'Jugador',
        photoURL: user.photoURL || base.photoURL || '',
        totalPlays: (Number(base.totalPlays) || 0) + addPlays,
        totalSeconds: (Number(base.totalSeconds) || 0) + Math.max(0, Math.round(addSeconds)),
        favoriteSystem,
        systems: sysCounts,
        lastGameTitle: game?.title || base.lastGameTitle || '',
        lastPlayedAt: Date.now(),
      }
    })
  } catch {}
}

export function subscribeGameStats(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'stats/games'),
    (snap) => {
      const val = snap.val()
      const list = val ? Object.values(val).filter(Boolean) : []
      list.sort((a, b) => (b.plays || 0) - (a.plays || 0) || (b.totalSeconds || 0) - (a.totalSeconds || 0))
      callback(list)
    },
    () => callback([])
  )
}

export function subscribeUserStats(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'stats/users'),
    (snap) => {
      const val = snap.val()
      const list = val ? Object.values(val).filter(Boolean) : []
      list.sort((a, b) => (b.totalSeconds || 0) - (a.totalSeconds || 0) || (b.totalPlays || 0) - (a.totalPlays || 0))
      callback(list)
    },
    () => callback([])
  )
}

// ---------- SALAS MULTIJUGADOR 2P PERSISTENTES Y RECONECTABLES (FIREBASE RTDB) ----------
export function subscribeMultiplayerRooms(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'rooms'),
    (snap) => {
      const val = snap.val()
      const now = Date.now()
      const list = val
        ? Object.values(val)
            .filter(Boolean)
            .filter((r) => {
              // Mantiene salas activas hasta 8 horas, o hasta 30 min si el host perdió conexión
              if (r.createdAt && now - r.createdAt > 8 * 60 * 60 * 1000) return false
              if (r.hostOnline === false && r.hostDisconnectedAt && now - Number(r.hostDisconnectedAt) > 30 * 60 * 1000) {
                return false
              }
              return true
            })
        : []
      list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
      callback(list)
    },
    () => callback([])
  )
}

export async function createMultiplayerRoomInCloud({ hostUser, game, core, netplayUrl = '', mode = 'netplay', roomName = '' }) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUser?.uid) throw new Error('Inicia sesión para crear una sala 2P.')

  const code = 'AT-' + Math.random().toString(36).substring(2, 6).toUpperCase()
  const roomId = `room_${code.replace(/[^A-Z0-9]/g, '')}_${Date.now().toString(36)}`
  const roomRef = dbRef(db, `rooms/${roomId}`)

  const payload = {
    id: roomId,
    code,
    name: roomName.trim() || `Sala de ${hostUser.displayName}`,
    hostUid: hostUser.uid,
    hostName: hostUser.displayName || 'Host',
    hostPhoto: hostUser.photoURL || '',
    hostOnline: true,
    hostDisconnectedAt: null,
    gameId: game.id,
    gameTitle: game.title,
    gameCover: game.cover || '',
    system: game.system || 'arcade',
    core: core || game.core || '',
    netplayUrl: netplayUrl || '',
    mode: mode === 'direct' ? 'direct' : 'netplay',
    status: 'open', // 'open' | 'playing'
    maxPlayers: 2,
    players: {
      [hostUser.uid]: {
        uid: hostUser.uid,
        displayName: hostUser.displayName || 'Host',
        photoURL: hostUser.photoURL || '',
        role: 'host',
        online: true,
        joinedAt: Date.now(),
      },
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }

  await set(roomRef, payload)
  // En lugar de borrar la sala si se reinicia el navegador, marca al host como reconectando
  onDisconnect(roomRef)
    .update({
      hostOnline: false,
      hostDisconnectedAt: serverTimestamp(),
    })
    .catch(() => {})
  return payload
}

export async function reclaimHostRoomInCloud(roomId, hostUser) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !hostUser?.uid) return
  const roomRef = dbRef(db, `rooms/${roomId}`)
  try {
    await update(roomRef, {
      hostOnline: true,
      hostDisconnectedAt: null,
      updatedAt: Date.now(),
      [`players/${hostUser.uid}/online`]: true,
    })
    onDisconnect(roomRef)
      .update({
        hostOnline: false,
        hostDisconnectedAt: serverTimestamp(),
      })
      .catch(() => {})
  } catch {}
}

export async function joinMultiplayerRoomInCloud(roomId, user) {
  const { ready, db } = ensureFirebase()
  if (!ready || !user?.uid || !roomId) throw new Error('No se pudo unir a la sala.')

  const playerRef = dbRef(db, `rooms/${roomId}/players/${user.uid}`)
  await set(playerRef, {
    uid: user.uid,
    displayName: user.displayName || 'Jugador 2',
    photoURL: user.photoURL || '',
    role: 'guest',
    online: true,
    joinedAt: Date.now(),
  })
  // Si P2 recarga el navegador, marca online=false temporalmente en vez de expulsarlo al instante
  onDisconnect(playerRef)
    .update({ online: false, disconnectedAt: serverTimestamp() })
    .catch(() => {})
}

export async function leaveMultiplayerRoomInCloud(roomId, uid, closeRoom = false) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !uid) return
  try {
    if (closeRoom) {
      await remove(dbRef(db, `rooms/${roomId}`))
    } else {
      await remove(dbRef(db, `rooms/${roomId}/players/${uid}`))
    }
  } catch {}
}

export async function sendRoomChatMessageInCloud(roomId, user, text) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !user?.uid || !text.trim()) return
  const msgRef = push(dbRef(db, `rooms/${roomId}/messages`))
  await set(msgRef, {
    uid: user.uid,
    sender: user.displayName || 'Jugador',
    text: text.trim().slice(0, 180),
    sentAt: Date.now(),
  })
}

// ---------- SEÑALIZACIÓN 2P DIRECTO (P1 HOST <-> P2 CONTROL REMOTO) ----------
export async function resetRoomRtcNode(roomId) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId) return
  try {
    await remove(dbRef(db, `rooms/${roomId}/rtc`))
    await remove(dbRef(db, `rooms/${roomId}/liteFrame`))
    await remove(dbRef(db, `rooms/${roomId}/liteInputs`))
  } catch {}
}

export async function registerRoomGuestRtc(roomId, guestUser, mode = 'webrtc') {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !guestUser?.uid) return
  const gRef = dbRef(db, `rooms/${roomId}/rtc/${guestUser.uid}`)
  await set(gRef, {
    uid: guestUser.uid,
    displayName: guestUser.displayName || 'Jugador 2',
    mode,
    sessionNonce: Date.now(),
    joinedAt: Date.now(),
  })
  onDisconnect(gRef).remove().catch(() => {})
}

export async function updateRoomGuestRtc(roomId, guestUid, patch) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !guestUid) return
  await update(dbRef(db, `rooms/${roomId}/rtc/${guestUid}`), patch)
}

export async function pushRoomRtcIce(roomId, guestUid, bucket, candidate) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !guestUid || !candidate) return
  const cRef = push(dbRef(db, `rooms/${roomId}/rtc/${guestUid}/${bucket}`))
  await set(cRef, candidate.toJSON ? candidate.toJSON() : candidate)
}

export function subscribeRoomRtcAll(roomId, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId) return () => {}
  return onValue(
    dbRef(db, `rooms/${roomId}/rtc`),
    (snap) => callback(snap.exists() ? snap.val() : {}),
    () => callback({})
  )
}

export function subscribeRoomRtcSingle(roomId, guestUid, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !guestUid) return () => {}
  return onValue(
    dbRef(db, `rooms/${roomId}/rtc/${guestUid}`),
    (snap) => callback(snap.exists() ? snap.val() : null),
    () => callback(null)
  )
}

export async function removeRoomGuestRtc(roomId, guestUid) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !guestUid) return
  try {
    await remove(dbRef(db, `rooms/${roomId}/rtc/${guestUid}`))
  } catch {}
}

export async function publishRoomLiteFrame(roomId, img) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !img) return
  try {
    await set(dbRef(db, `rooms/${roomId}/liteFrame`), { img, ts: Date.now() })
  } catch {}
}

export function subscribeRoomLiteFrame(roomId, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId) return () => {}
  return onValue(
    dbRef(db, `rooms/${roomId}/liteFrame`),
    (snap) => callback(snap.exists() ? snap.val() : null),
    () => callback(null)
  )
}

export async function pushRoomLiteInput(roomId, guestUid, input) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId || !guestUid) return
  try {
    await set(dbRef(db, `rooms/${roomId}/liteInputs/${guestUid}`), {
      index: input.index,
      pressed: Boolean(input.pressed),
      seq: Date.now() + Math.random(),
    })
  } catch {}
}

export function subscribeRoomLiteInputs(roomId, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId) return () => {}
  return onValue(
    dbRef(db, `rooms/${roomId}/liteInputs`),
    (snap) => callback(snap.exists() ? snap.val() : {}),
    () => callback({})
  )
}

// ---------- ACTUALIZAR ESTADO DE SALA 2P (ej: 'playing') ----------
export async function updateMultiplayerRoomStatusInCloud(roomId, status) {
  const { ready, db } = ensureFirebase()
  if (!ready || !roomId) return
  try {
    await update(dbRef(db, `rooms/${roomId}`), {
      status,
      updatedAt: Date.now(),
    })
  } catch {}
}

// ---------- CHAT GENERAL DEL SALÓN ----------
export function subscribeGeneralChat(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'chat/general'),
    (snap) => {
      const val = snap.val()
      const list = val
        ? Object.entries(val)
            .map(([id, m]) => ({ id, ...(m || {}) }))
            .filter((m) => m.text)
            .sort((a, b) => (a.sentAt || 0) - (b.sentAt || 0))
            .slice(-60)
        : []
      callback(list)
    },
    () => callback([])
  )
}

export async function sendGeneralChatMessageInCloud(user, text) {
  const { ready, db } = ensureFirebase()
  if (!ready || !user?.uid || !text.trim()) return
  const msgRef = push(dbRef(db, 'chat/general'))
  await set(msgRef, {
    uid: user.uid,
    sender: user.displayName || 'Jugador',
    photoURL: user.photoURL || '',
    text: text.trim().slice(0, 220),
    sentAt: Date.now(),
  })
}

// ---------- STREAMING EN VIVO (ESPECTADOR WEBRTC P2P + MODO LIGERO + CHAT EN VIVO) ----------
export function subscribeLiveStreams(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'streams'),
    (snap) => {
      const val = snap.val()
      const now = Date.now()
      const list = val
        ? Object.values(val)
            .filter(Boolean)
            .filter((s) => s.active !== false && (!s.startedAt || now - s.startedAt < 8 * 60 * 60 * 1000))
        : []
      list.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
      callback(list)
    },
    () => callback([])
  )
}

export async function startLiveStreamRecord({ hostUser, game }) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUser?.uid) throw new Error('Inicia sesión para transmitir en vivo.')
  const streamRef = dbRef(db, `streams/${hostUser.uid}`)
  const payload = {
    hostUid: hostUser.uid,
    hostName: hostUser.displayName || 'Jugador',
    hostPhoto: hostUser.photoURL || '',
    gameId: game.id,
    gameTitle: game.title,
    gameCover: game.cover || '',
    system: game.system || 'arcade',
    active: true,
    startedAt: Date.now(),
  }
  await set(streamRef, payload)
  onDisconnect(streamRef).remove().catch(() => {})
  return payload
}

export async function stopLiveStreamRecord(hostUid) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid) return
  try {
    await remove(dbRef(db, `streams/${hostUid}`))
  } catch {}
}

export function subscribeStreamViewers(hostUid, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid) {
    callback({})
    return () => {}
  }
  return onValue(
    dbRef(db, `streams/${hostUid}/viewers`),
    (snap) => callback(snap.exists() ? snap.val() : {}),
    () => callback({})
  )
}

export async function registerStreamViewer(hostUid, viewerUser, mode = 'webrtc') {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid || !viewerUser?.uid) return
  const vRef = dbRef(db, `streams/${hostUid}/viewers/${viewerUser.uid}`)
  await set(vRef, {
    uid: viewerUser.uid,
    displayName: viewerUser.displayName || 'Espectador',
    mode,
    joinedAt: Date.now(),
  })
  onDisconnect(vRef).remove().catch(() => {})
}

export async function updateStreamViewerNode(hostUid, viewerUid, patch) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid || !viewerUid) return
  await update(dbRef(db, `streams/${hostUid}/viewers/${viewerUid}`), patch)
}

export async function pushStreamIceCandidate(hostUid, viewerUid, bucket, candidate) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid || !viewerUid || !candidate) return
  const cRef = push(dbRef(db, `streams/${hostUid}/viewers/${viewerUid}/${bucket}`))
  await set(cRef, candidate.toJSON ? candidate.toJSON() : candidate)
}

export function subscribeSingleStreamViewer(hostUid, viewerUid, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid || !viewerUid) return () => {}
  return onValue(
    dbRef(db, `streams/${hostUid}/viewers/${viewerUid}`),
    (snap) => callback(snap.exists() ? snap.val() : null),
    () => callback(null)
  )
}

export async function removeStreamViewer(hostUid, viewerUid) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid || !viewerUid) return
  try {
    await remove(dbRef(db, `streams/${hostUid}/viewers/${viewerUid}`))
  } catch {}
}

export async function publishStreamLiteFrame(hostUid, dataUrl) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid || !dataUrl) return
  try {
    await set(dbRef(db, `streams/${hostUid}/liteFrame`), {
      img: dataUrl,
      ts: Date.now(),
    })
  } catch {}
}

export function subscribeStreamLiteFrame(hostUid, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid) return () => {}
  return onValue(
    dbRef(db, `streams/${hostUid}/liteFrame`),
    (snap) => callback(snap.exists() ? snap.val() : null),
    () => callback(null)
  )
}

export function subscribeStreamChat(hostUid, callback) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, `streams/${hostUid}/messages`),
    (snap) => {
      const val = snap.val()
      const list = val
        ? Object.entries(val)
            .map(([id, m]) => ({ id, ...(m || {}) }))
            .filter((m) => m.text)
            .sort((a, b) => (a.sentAt || 0) - (b.sentAt || 0))
            .slice(-50)
        : []
      callback(list)
    },
    () => callback([])
  )
}

export async function sendStreamChatMessageInCloud(hostUid, user, text) {
  const { ready, db } = ensureFirebase()
  if (!ready || !hostUid || !user?.uid || !text.trim()) return
  const msgRef = push(dbRef(db, `streams/${hostUid}/messages`))
  await set(msgRef, {
    uid: user.uid,
    sender: user.displayName || 'Espectador',
    text: text.trim().slice(0, 200),
    sentAt: Date.now(),
  })
}


// ---------- BUZÓN DE FEEDBACK Y REPORTES DE JUGADORES ----------
export async function submitFeedbackInCloud({ user, category = 'suggestion', message = '', game = null, device = null }) {
  const { ready, db } = ensureFirebase()
  if (!ready || !user?.uid) throw new Error('Inicia sesión para enviar comentarios.')
  const cleanMsg = String(message || '').trim().slice(0, 600)
  if (!cleanMsg) throw new Error('Escribe un mensaje antes de enviar.')

  const itemRef = push(dbRef(db, 'feedback'))
  const payload = {
    id: itemRef.key,
    uid: user.uid,
    displayName: user.displayName || 'Jugador',
    email: user.email || '',
    category,
    message: cleanMsg,
    gameId: game?.id || '',
    gameTitle: game?.title || '',
    gameSystem: game?.system || '',
    deviceLabel: device?.label || '',
    browser: device?.browser || '',
    isStandalone: Boolean(device?.isStandalone),
    status: 'open', // 'open' | 'resolved'
    createdAt: Date.now(),
  }
  await set(itemRef, payload)
  return payload
}

export function subscribeFeedback(callback) {
  const { ready, db } = ensureFirebase()
  if (!ready) {
    callback([])
    return () => {}
  }
  return onValue(
    dbRef(db, 'feedback'),
    (snap) => {
      const val = snap.val()
      const list = val
        ? Object.entries(val)
            .map(([id, item]) => ({ id, ...(item || {}) }))
            .filter((x) => x.message)
        : []
      list.sort((a, b) => {
        if ((a.status === 'open') !== (b.status === 'open')) return a.status === 'open' ? -1 : 1
        return (b.createdAt || 0) - (a.createdAt || 0)
      })
      callback(list)
    },
    () => callback([])
  )
}

export async function updateFeedbackStatusInCloud(id, status) {
  const { ready, db } = ensureFirebase()
  if (!ready || !id) return
  await update(dbRef(db, `feedback/${id}`), {
    status,
    updatedAt: Date.now(),
  })
}

export async function deleteFeedbackInCloud(id) {
  const { ready, db } = ensureFirebase()
  if (!ready || !id) return
  await remove(dbRef(db, `feedback/${id}`))
}
