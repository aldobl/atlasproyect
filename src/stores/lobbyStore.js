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
const STORAGE_MP_MODE = 'atlas_admin_mp_mode_v1'
const STORAGE_AUTO_NETPLAY = 'atlas_admin_auto_netplay_v1'
const STORAGE_MP_VIS = 'atlas_admin_mp_vis_v1'
const STORAGE_STREAM_ENABLED = 'atlas_admin_stream_v1'

export const useLobbyStore = defineStore('lobby', () => {
  const auth = useAuthStore()

  const playerName = ref(localStorage.getItem('atlas_player_name') || 'Player_1')
  const customNetplayUrl = ref(localStorage.getItem('atlas_netplay_url') || '')
  const globalNetplayUrl = ref('')

  // Control exclusivo del Administrador (sincronizado con Firebase platform/settings + respaldo local)
  const storedMode = localStorage.getItem(STORAGE_MP_MODE)
  const adminMultiplayerMode = ref(storedMode === 'direct' ? 'direct' : 'netplay')
  const adminAutoNetplay = ref(localStorage.getItem(STORAGE_AUTO_NETPLAY) !== 'false')
  // Feature Flags v0.14 (Fase 1): Por defecto Streaming oculto y 2P en Laboratorio Admin
  const storedMpVis = localStorage.getItem(STORAGE_MP_VIS)
  const multiplayerVisibility = ref(['off', 'admin', 'all'].includes(storedMpVis) ? storedMpVis : 'admin')
  const streamingEnabled = ref(localStorage.getItem(STORAGE_STREAM_ENABLED) === 'true')

  const rooms = ref([])
  const generalMessages = ref([])
  const activeRoomId = ref(localStorage.getItem(STORAGE_ACTIVE_ROOM) || null)
  const pendingJoinCode = ref('')

  // Cuando Jugador 2 entra en modo Directo WebRTC (RemotePlayer2View)
  const remoteP2Active = ref(false)

  // Estado real del servidor Netplay en Render
  const netplayWakeState = ref('idle') // 'idle' | 'waking' | 'ready' | 'error'
  const netplayWakeDetail = ref('')
  let lastWakeAt = 0
  let keepAliveTimer = null

  let unsubSettings = null
  let unsubRooms = null
  let unsubGeneralChat = null
  let reclaimedRoomId = null

  const effectiveNetplayUrl = computed(
    () => (customNetplayUrl.value || globalNetplayUrl.value || '').trim().replace(/\/+$/, '')
  )

  const effectiveMultiplayerMode = computed(() => {
    if (adminMultiplayerMode.value === 'direct') return 'direct'
    return effectiveNetplayUrl.value ? 'netplay' : 'direct'
  })

  const canSeeMultiplayer = computed(() => {
    if (!auth.canAccessCloudCatalog) return false
    if (multiplayerVisibility.value === 'all') return true
    if (multiplayerVisibility.value === 'admin') return auth.isAdmin
    return false
  })

  const canUseStreaming = computed(() => {
    return Boolean(auth.canAccessCloudCatalog && streamingEnabled.value)
  })

  const activeRoom = computed(
    () => rooms.value.find((r) => r.id === activeRoomId.value) || null
  )

  // Obedece siempre el motor elegido actualmente por el Administrador (evita que salas viejas fuercen Render)
  const activeRoomMode = computed(() => effectiveMultiplayerMode.value)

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

  function setLocalMpMode(mode) {
    const clean = mode === 'direct' ? 'direct' : 'netplay'
    adminMultiplayerMode.value = clean
    localStorage.setItem(STORAGE_MP_MODE, clean)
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
    setLocalMpMode(cleanMode)
    await savePlatformSettingsToCloud({ multiplayerMode: cleanMode })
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

  async function saveFeatureFlags({ mpVisibility, streaming }) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede cambiar funciones activas.')
    const patch = {}
    if (['off', 'admin', 'all'].includes(mpVisibility)) {
      multiplayerVisibility.value = mpVisibility
      localStorage.setItem(STORAGE_MP_VIS, mpVisibility)
      patch.multiplayerVisibility = mpVisibility
    }
    if (typeof streaming === 'boolean') {
      streamingEnabled.value = streaming
      localStorage.setItem(STORAGE_STREAM_ENABLED, String(streaming))
      patch.streamingEnabled = streaming
    }
    if (Object.keys(patch).length) {
      await savePlatformSettingsToCloud(patch)
      syncRoomListenersForVisibility()
    }
  }

  async function saveGlobalAutoNetplay(enabled) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede cambiar Auto-Netplay.')
    const clean = Boolean(enabled)
    adminAutoNetplay.value = clean
    localStorage.setItem(STORAGE_AUTO_NETPLAY, String(clean))
    await savePlatformSettingsToCloud({ autoNetplay: clean })
  }

  async function saveGlobalMultiplayerSettings({ mode, netplayUrl, autoNetplay = true }) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede configurar el modo 2P.')
    const cleanMode = mode === 'direct' ? 'direct' : 'netplay'
    const cleanUrl = (netplayUrl || '').trim().replace(/\/+$/, '')
    const cleanAuto = autoNetplay !== false
    setLocalMpMode(cleanMode)
    adminAutoNetplay.value = cleanAuto
    localStorage.setItem(STORAGE_AUTO_NETPLAY, String(cleanAuto))
    await savePlatformSettingsToCloud({
      multiplayerMode: cleanMode,
      netplayUrl: cleanUrl,
      autoNetplay: cleanAuto,
    })
    globalNetplayUrl.value = cleanUrl
    if (cleanMode === 'netplay' && cleanUrl) {
      wakeNetplayServer(true)
    }
  }

  /**
   * Prueba real del servidor Render (/list con CORS) para no reportar falsos positivos
   * cuando Render devuelve 404/502 o aún no responde al protocolo de EmulatorJS.
   */
  async function wakeNetplayServer(force = false) {
    const url = effectiveNetplayUrl.value
    if (!url) {
      netplayWakeState.value = 'idle'
      netplayWakeDetail.value = ''
      return false
    }
    const now = Date.now()
    if (!force && netplayWakeState.value === 'ready' && now - lastWakeAt < 5 * 60 * 1000) {
      return true
    }
    netplayWakeState.value = 'waking'
    netplayWakeDetail.value = 'Verificando servidor Render...'
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 32000)
      const res = await fetch(`${url}/list`, { mode: 'cors', cache: 'no-store', signal: controller.signal })
      clearTimeout(timer)
      if (!res.ok) {
        netplayWakeState.value = 'error'
        netplayWakeDetail.value = `Render respondió HTTP ${res.status} en /list`
        return false
      }
      lastWakeAt = Date.now()
      netplayWakeState.value = 'ready'
      netplayWakeDetail.value = 'Servidor Netplay operativo (/list OK)'
      return true
    } catch {
      // Fallback: si CORS bloqueó /list, intenta un ping simple para despertar la instancia
      try {
        const controller2 = new AbortController()
        const timer2 = setTimeout(() => controller2.abort(), 20000)
        await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller2.signal })
        clearTimeout(timer2)
        netplayWakeState.value = 'error'
        netplayWakeDetail.value = 'Render respondió pero /list no devolvió CORS OK (revisa logs de Render)'
        return false
      } catch {
        netplayWakeState.value = 'error'
        netplayWakeDetail.value = 'No se pudo conectar con Render (verifica la URL o si sigue despertando)'
        return false
      }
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

  function syncRoomListenersForVisibility() {
    if (!canSeeMultiplayer.value) {
      stopKeepAlive()
      remoteP2Active.value = false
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
      return
    }

    if (!unsubRooms) {
      unsubRooms = subscribeMultiplayerRooms((list) => {
        rooms.value = list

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

  function startMultiplayer() {
    if (!auth.canAccessCloudCatalog) return

    const params = new URLSearchParams(window.location.search)
    const joinParam = (params.get('join') || '').trim().toUpperCase()
    if (joinParam) pendingJoinCode.value = joinParam

    if (!unsubSettings) {
      unsubSettings = subscribePlatformSettings((settings) => {
        if (typeof settings?.netplayUrl === 'string') {
          globalNetplayUrl.value = settings.netplayUrl.trim().replace(/\/+$/, '')
        }
        if (settings?.multiplayerMode === 'direct' || settings?.multiplayerMode === 'netplay') {
          setLocalMpMode(settings.multiplayerMode)
        }
        if (typeof settings?.autoNetplay === 'boolean') {
          adminAutoNetplay.value = settings.autoNetplay
          localStorage.setItem(STORAGE_AUTO_NETPLAY, String(settings.autoNetplay))
        }
        if (['off', 'admin', 'all'].includes(settings?.multiplayerVisibility)) {
          multiplayerVisibility.value = settings.multiplayerVisibility
          localStorage.setItem(STORAGE_MP_VIS, settings.multiplayerVisibility)
        }
        if (typeof settings?.streamingEnabled === 'boolean') {
          streamingEnabled.value = settings.streamingEnabled
          localStorage.setItem(STORAGE_STREAM_ENABLED, String(settings.streamingEnabled))
        }
        syncRoomListenersForVisibility()
      })
    }

    syncRoomListenersForVisibility()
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

  function canCloseRoom(room) {
    if (!room || !auth.uid) return false
    return Boolean(auth.isAdmin || room.hostUid === auth.uid)
  }

  async function closeRoom(room) {
    if (!room?.id) return
    if (!canCloseRoom(room)) {
      throw new Error('Solo el creador de la sala o el Administrador puede cerrarla.')
    }
    if (activeRoomId.value === room.id) {
      stopKeepAlive()
      remoteP2Active.value = false
      reclaimedRoomId = null
      persistActiveRoomId(null)
    }
    await leaveMultiplayerRoomInCloud(room.id, auth.uid, true)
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
    if (effectiveMultiplayerMode.value === 'netplay') {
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
      const shouldDestroy = Boolean(room && (room.hostUid === auth.uid || auth.isAdmin))
      await leaveMultiplayerRoomInCloud(id, auth.uid, shouldDestroy)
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
    multiplayerVisibility,
    streamingEnabled,
    canSeeMultiplayer,
    canUseStreaming,
    effectiveMultiplayerMode,
    activeRoomMode,
    netplayWakeState,
    netplayWakeDetail,
    rooms,
    generalMessages,
    activeRoomId,
    activeRoom,
    isHostOfActiveRoom,
    activeRoomMessages,
    pendingJoinCode,
    remoteP2Active,
    canCloseRoom,
    closeRoom,
    setPlayerName,
    setNetplayServerUrl,
    saveGlobalMultiplayerMode,
    saveFeatureFlags,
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
