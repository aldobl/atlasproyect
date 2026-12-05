import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  subscribePlatformSettings,
  savePlatformSettingsToCloud,
  subscribeMultiplayerRooms,
  createMultiplayerRoomInCloud,
  reclaimHostRoomInCloud,
  joinMultiplayerRoomInCloud,
  leaveMultiplayerRoomInCloud,
  updateMultiplayerRoomStatusInCloud,
  sendRoomChatMessageInCloud,
  subscribeGeneralChat,
  sendGeneralChatMessageInCloud,
} from '../services/firebaseService'
import { getCoreForGame } from '../services/coreMapper'
import { useAuthStore } from './authStore'

const STORAGE_ACTIVE_ROOM = 'atlas_active_room_v1'

export const useLobbyStore = defineStore('lobby', () => {
  const auth = useAuthStore()

  const playerName = ref(localStorage.getItem('atlas_player_name') || 'Player_1')
  const customNetplayUrl = ref(localStorage.getItem('atlas_netplay_url') || '')
  const globalNetplayUrl = ref('')

  // Control exclusivo del Administrador (guardado en Firebase platform/settings):
  // 'netplay' = Servidor Render (60 FPS nativos, audio y cero calentamiento)
  // 'direct'  = 2P Directo WebRTC (1 clic sin servidor externo)
  const adminMultiplayerMode = ref('netplay')
  const adminAutoNetplay = ref(true)

  const rooms = ref([])
  const generalMessages = ref([])
  const activeRoomId = ref(localStorage.getItem(STORAGE_ACTIVE_ROOM) || null)
  const pendingJoinCode = ref('')

  // Cuando Jugador 2 entra en modo Directo WebRTC (RemotePlayer2View)
  const remoteP2Active = ref(false)

  // Estado del servidor Netplay en Render (Auto-Wake + Keep-Alive)
  const netplayWakeState = ref('idle') // 'idle' | 'waking' | 'ready' | 'error'
  let lastWakeAt = 0
  let keepAliveTimer = null

  let unsubSettings = null
  let unsubRooms = null
  let unsubGeneralChat = null
  let reclaimedRoomId = null

  const effectiveNetplayUrl = computed(
    () => (customNetplayUrl.value || globalNetplayUrl.value || '').trim().replace(/\/+$/, '')
  )

  // Modo efectivo para nuevas salas: usa Render Netplay si el Admin lo eligió Y hay URL configurada;
  // si falta la URL de Render, cae automáticamente a 'direct' para que nunca falle.
  const effectiveMultiplayerMode = computed(() => {
    if (adminMultiplayerMode.value === 'direct') return 'direct'
    return effectiveNetplayUrl.value ? 'netplay' : 'direct'
  })

  const activeRoom = computed(
    () => rooms.value.find((r) => r.id === activeRoomId.value) || null
  )

  const activeRoomMode = computed(() => {
    if (!activeRoom.value) return effectiveMultiplayerMode.value
    const roomDeclared = activeRoom.value.mode
    if (roomDeclared === 'direct') return 'direct'
    if (roomDeclared === 'netplay') {
      return activeRoom.value.netplayUrl || effectiveNetplayUrl.value ? 'netplay' : 'direct'
    }
    return effectiveMultiplayerMode.value
  })

  const isHostOfActiveRoom = computed(
    () => Boolean(activeRoom.value && activeRoom.value.hostUid === auth.uid)
  )

  const activeRoomMessages = computed(() => {
    const msgs = activeRoom.value?.messages
    if (!msgs || typeof msgs !== 'object') return []
    return Object.entries(msgs)
      .map(([id, m]) => ({ id, ...(m || {}) }))
      .filter((m) => m.text)
      .sort((a, b) => (a.sentAt || 0) - (b.sentAt || 0))
      .slice(-50)
  })

  function persistActiveRoomId(id) {
    activeRoomId.value = id || null
    if (id) {
      localStorage.setItem(STORAGE_ACTIVE_ROOM, id)
    } else {
      localStorage.removeItem(STORAGE_ACTIVE_ROOM)
    }
  }

  function setPlayerName(name) {
    playerName.value = name.trim() || 'Player_1'
    localStorage.setItem('atlas_player_name', playerName.value)
  }

  function setNetplayServerUrl(url) {
    customNetplayUrl.value = url.trim().replace(/\/+$/, '')
    localStorage.setItem('atlas_netplay_url', customNetplayUrl.value)
  }

  async function saveGlobalMultiplayerMode(mode) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede cambiar el motor Multijugador.')
    const cleanMode = mode === 'direct' ? 'direct' : 'netplay'
    await savePlatformSettingsToCloud({ multiplayerMode: cleanMode })
    adminMultiplayerMode.value = cleanMode
    if (cleanMode === 'netplay' && effectiveNetplayUrl.value) {
      wakeNetplayServer(false)
    }
  }

  async function saveGlobalNetplayUrl(url) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede guardar el servidor Netplay global.')
    const clean = url.trim().replace(/\/+$/, '')
    await savePlatformSettingsToCloud({ netplayUrl: clean })
    globalNetplayUrl.value = clean
    if (clean && adminMultiplayerMode.value === 'netplay') {
      wakeNetplayServer(true)
    }
  }

  async function saveGlobalAutoNetplay(enabled) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede cambiar Auto-Netplay.')
    const clean = Boolean(enabled)
    await savePlatformSettingsToCloud({ autoNetplay: clean })
    adminAutoNetplay.value = clean
  }

  async function saveGlobalMultiplayerSettings({ mode, netplayUrl, autoNetplay = true }) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede configurar el modo 2P.')
    const cleanMode = mode === 'direct' ? 'direct' : 'netplay'
    const cleanUrl = (netplayUrl || '').trim().replace(/\/+$/, '')
    const cleanAuto = autoNetplay !== false
    await savePlatformSettingsToCloud({
      multiplayerMode: cleanMode,
      netplayUrl: cleanUrl,
      autoNetplay: cleanAuto,
    })
    adminMultiplayerMode.value = cleanMode
    globalNetplayUrl.value = cleanUrl
    adminAutoNetplay.value = cleanAuto
    if (cleanMode === 'netplay' && cleanUrl) {
      wakeNetplayServer(true)
    }
  }

  /**
   * Pulso silencioso para despertar Render automáticamente antes de jugar
   * sin que los jugadores tengan que abrir pestañas externas.
   */
  async function wakeNetplayServer(force = false) {
    const url = effectiveNetplayUrl.value
    if (!url) {
      netplayWakeState.value = 'idle'
      return false
    }
    const now = Date.now()
    if (!force && netplayWakeState.value === 'ready' && now - lastWakeAt < 5 * 60 * 1000) {
      return true
    }
    netplayWakeState.value = 'waking'
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 30000)
      await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal })
      clearTimeout(timer)
      lastWakeAt = Date.now()
      netplayWakeState.value = 'ready'
      return true
    } catch {
      netplayWakeState.value = 'error'
      return false
    }
  }

  function startKeepAlive() {
    stopKeepAlive()
    keepAliveTimer = setInterval(() => {
      if (effectiveNetplayUrl.value && activeRoomId.value && activeRoomMode.value === 'netplay') {
        wakeNetplayServer(true)
      }
    }, 8 * 60 * 1000)
  }

  function stopKeepAlive() {
    if (keepAliveTimer) {
      clearInterval(keepAliveTimer)
      keepAliveTimer = null
    }
  }

  function startMultiplayer() {
    if (!auth.canAccessCloudCatalog) return

    const params = new URLSearchParams(window.location.search)
    const joinParam = (params.get('join') || '').trim().toUpperCase()
    if (joinParam) pendingJoinCode.value = joinParam

    if (!unsubSettings) {
      unsubSettings = subscribePlatformSettings((settings) => {
        globalNetplayUrl.value = (settings?.netplayUrl || '').trim().replace(/\/+$/, '')
        adminMultiplayerMode.value = settings?.multiplayerMode === 'direct' ? 'direct' : 'netplay'
        adminAutoNetplay.value = settings?.autoNetplay !== false
        if (adminMultiplayerMode.value === 'netplay' && globalNetplayUrl.value) {
          wakeNetplayServer(false)
        }
      })
    }

    if (!unsubRooms) {
      unsubRooms = subscribeMultiplayerRooms((list) => {
        rooms.value = list

        // RECONEXIÓN AUTOMÁTICA tras recargar navegador o perder señal:
        const myHosted = list.find((r) => r.hostUid === auth.uid)
        if (myHosted) {
          if (activeRoomId.value !== myHosted.id) {
            persistActiveRoomId(myHosted.id)
          }
          if (reclaimedRoomId !== myHosted.id || myHosted.hostOnline === false) {
            reclaimedRoomId = myHosted.id
            reclaimHostRoomInCloud(myHosted.id, {
              uid: auth.uid,
              displayName: auth.displayName,
              photoURL: auth.photoURL,
            })
          }
          startKeepAlive()
          return
        }

        if (activeRoomId.value) {
          const stillExists = list.find((r) => r.id === activeRoomId.value)
          if (!stillExists) {
            persistActiveRoomId(null)
            remoteP2Active.value = false
            stopKeepAlive()
          } else if (stillExists.players?.[auth.uid]?.online === false) {
            joinMultiplayerRoomInCloud(stillExists.id, {
              uid: auth.uid,
              displayName: auth.displayName,
              photoURL: auth.photoURL,
            }).catch(() => {})
          }
        }
      })
    }

    if (!unsubGeneralChat) {
      unsubGeneralChat = subscribeGeneralChat((list) => {
        generalMessages.value = list
      })
    }
  }

  function stopMultiplayer() {
    stopKeepAlive()
    remoteP2Active.value = false
    reclaimedRoomId = null
    if (unsubSettings) {
      unsubSettings()
      unsubSettings = null
    }
    if (unsubRooms) {
      unsubRooms()
      unsubRooms = null
    }
    if (unsubGeneralChat) {
      unsubGeneralChat()
      unsubGeneralChat = null
    }
    rooms.value = []
    generalMessages.value = []
  }

  async function createRoom(game, roomName = '') {
    if (!auth.canAccessCloudCatalog) throw new Error('Necesitas una cuenta aprobada para crear salas 2P.')
    const modeToUse = effectiveMultiplayerMode.value
    if (modeToUse === 'netplay') {
      wakeNetplayServer(false)
    }

    const oldHosted = rooms.value.find((r) => r.hostUid === auth.uid)
    if (oldHosted) {
      await leaveMultiplayerRoomInCloud(oldHosted.id, auth.uid, true)
    }

    const room = await createMultiplayerRoomInCloud({
      hostUser: {
        uid: auth.uid,
        displayName: auth.displayName,
        photoURL: auth.photoURL,
      },
      game,
      core: getCoreForGame(game),
      netplayUrl: modeToUse === 'netplay' ? effectiveNetplayUrl.value : '',
      mode: modeToUse,
      roomName,
    })
    persistActiveRoomId(room.id)
    reclaimedRoomId = room.id
    startKeepAlive()
    return room
  }

  async function joinRoom(room) {
    if (!auth.canAccessCloudCatalog) throw new Error('Necesitas una cuenta aprobada para unirte a una sala 2P.')
    if (!room?.id) throw new Error('Sala no disponible.')
    if ((room.mode || effectiveMultiplayerMode.value) === 'netplay') {
      wakeNetplayServer(false)
    }
    if (room.hostUid !== auth.uid) {
      await joinMultiplayerRoomInCloud(room.id, {
        uid: auth.uid,
        displayName: auth.displayName,
        photoURL: auth.photoURL,
      })
    } else {
      await reclaimHostRoomInCloud(room.id, {
        uid: auth.uid,
        displayName: auth.displayName,
        photoURL: auth.photoURL,
      })
    }
    persistActiveRoomId(room.id)
    pendingJoinCode.value = ''
    startKeepAlive()
    return room
  }

  async function joinRoomByCode(code) {
    const clean = code.trim().toUpperCase()
    const found = rooms.value.find((r) => (r.code || '').toUpperCase() === clean)
    if (!found) throw new Error(`No existe ninguna sala activa con el código "${clean}".`)
    return await joinRoom(found)
  }

  async function markActiveRoomPlaying() {
    if (!activeRoomId.value) return
    await updateMultiplayerRoomStatusInCloud(activeRoomId.value, 'playing')
  }

  async function markActiveRoomOpen() {
    if (!activeRoomId.value) return
    await updateMultiplayerRoomStatusInCloud(activeRoomId.value, 'open')
  }

  function enterRemoteP2Play() {
    if (!activeRoom.value || isHostOfActiveRoom.value) return
    remoteP2Active.value = true
  }

  function exitRemoteP2Play() {
    remoteP2Active.value = false
  }

  async function leaveActiveRoom() {
    stopKeepAlive()
    const room = activeRoom.value
    const id = activeRoomId.value
    remoteP2Active.value = false
    reclaimedRoomId = null
    persistActiveRoomId(null)
    if (id && auth.uid) {
      await leaveMultiplayerRoomInCloud(id, auth.uid, room?.hostUid === auth.uid)
    }
  }

  async function sendChatMessage(text) {
    if (!activeRoomId.value || !auth.uid || !text.trim()) return
    await sendRoomChatMessageInCloud(
      activeRoomId.value,
      { uid: auth.uid, displayName: auth.displayName },
      text
    )
  }

  async function sendGeneralMessage(text) {
    if (!auth.uid || !text.trim()) return
    await sendGeneralChatMessageInCloud(
      { uid: auth.uid, displayName: auth.displayName, photoURL: auth.photoURL },
      text
    )
  }

  function getRoomInviteLink(code) {
    const url = new URL(`${window.location.origin}${window.location.pathname}`)
    url.searchParams.set('join', code)
    return url.toString()
  }

  return {
    playerName,
    netplayServerUrl: effectiveNetplayUrl,
    customNetplayUrl,
    globalNetplayUrl,
    effectiveNetplayUrl,
    adminMultiplayerMode,
    adminAutoNetplay,
    effectiveMultiplayerMode,
    activeRoomMode,
    netplayWakeState,
    rooms,
    generalMessages,
    activeRoomId,
    activeRoom,
    isHostOfActiveRoom,
    activeRoomMessages,
    pendingJoinCode,
    remoteP2Active,
    setPlayerName,
    setNetplayServerUrl,
    saveGlobalMultiplayerMode,
    saveGlobalAutoNetplay,
    saveGlobalNetplayUrl,
    saveGlobalMultiplayerSettings,
    wakeNetplayServer,
    startMultiplayer,
    stopMultiplayer,
    createRoom,
    joinRoom,
    joinRoomByCode,
    markActiveRoomPlaying,
    markActiveRoomOpen,
    enterRemoteP2Play,
    exitRemoteP2Play,
    leaveActiveRoom,
    sendChatMessage,
    sendGeneralMessage,
    getRoomInviteLink,
  }
})
