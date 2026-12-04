import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  subscribePlatformSettings,
  savePlatformSettingsToCloud,
  subscribeMultiplayerRooms,
  createMultiplayerRoomInCloud,
  joinMultiplayerRoomInCloud,
  leaveMultiplayerRoomInCloud,
  updateMultiplayerRoomStatusInCloud,
  sendRoomChatMessageInCloud,
  subscribeGeneralChat,
  sendGeneralChatMessageInCloud,
} from '../services/firebaseService'
import { getCoreForGame } from '../services/coreMapper'
import { useAuthStore } from './authStore'

export const useLobbyStore = defineStore('lobby', () => {
  const auth = useAuthStore()

  const playerName = ref(localStorage.getItem('atlas_player_name') || 'Player_1')
  const customNetplayUrl = ref(localStorage.getItem('atlas_netplay_url') || '')
  const globalNetplayUrl = ref('')

  const rooms = ref([])
  const generalMessages = ref([])
  const activeRoomId = ref(null)
  const pendingJoinCode = ref('')

  // Estado del servidor Netplay en Render (Auto-Wake)
  const netplayWakeState = ref('idle') // 'idle' | 'waking' | 'ready' | 'error'
  let lastWakeAt = 0
  let keepAliveTimer = null

  let unsubSettings = null
  let unsubRooms = null
  let unsubGeneralChat = null

  const effectiveNetplayUrl = computed(
    () => (customNetplayUrl.value || globalNetplayUrl.value || '').trim().replace(/\/+$/, '')
  )

  const activeRoom = computed(
    () => rooms.value.find((r) => r.id === activeRoomId.value) || null
  )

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
      .slice(-45)
  })

  function setPlayerName(name) {
    playerName.value = name.trim() || 'Player_1'
    localStorage.setItem('atlas_player_name', playerName.value)
  }

  function setNetplayServerUrl(url) {
    customNetplayUrl.value = url.trim().replace(/\/+$/, '')
    localStorage.setItem('atlas_netplay_url', customNetplayUrl.value)
  }

  async function saveGlobalNetplayUrl(url) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede guardar el servidor Netplay global.')
    const clean = url.trim().replace(/\/+$/, '')
    await savePlatformSettingsToCloud({ netplayUrl: clean })
    globalNetplayUrl.value = clean
    if (clean) wakeNetplayServer(true)
  }

  /**
   * Envía un ping silencioso a Render para despertar el servidor Netplay automáticamente
   * sin que el usuario tenga que abrir otra pestaña a mano.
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
      const timer = setTimeout(() => controller.abort(), 28000)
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
      if (effectiveNetplayUrl.value && activeRoomId.value) {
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
        if (globalNetplayUrl.value) {
          wakeNetplayServer(false)
        }
      })
    }
    if (!unsubRooms) {
      unsubRooms = subscribeMultiplayerRooms((list) => {
        rooms.value = list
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
    if (activeRoomId.value) {
      leaveActiveRoom()
    }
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
    wakeNetplayServer(false)
    const room = await createMultiplayerRoomInCloud({
      hostUser: {
        uid: auth.uid,
        displayName: auth.displayName,
        photoURL: auth.photoURL,
      },
      game,
      core: getCoreForGame(game),
      netplayUrl: effectiveNetplayUrl.value,
      roomName,
    })
    activeRoomId.value = room.id
    startKeepAlive()
    return room
  }

  async function joinRoom(room) {
    if (!auth.canAccessCloudCatalog) throw new Error('Necesitas una cuenta aprobada para unirte a una sala 2P.')
    if (!room?.id) throw new Error('Sala no disponible.')
    wakeNetplayServer(false)
    if (room.hostUid !== auth.uid) {
      await joinMultiplayerRoomInCloud(room.id, {
        uid: auth.uid,
        displayName: auth.displayName,
        photoURL: auth.photoURL,
      })
    }
    activeRoomId.value = room.id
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

  async function leaveActiveRoom() {
    stopKeepAlive()
    const room = activeRoom.value
    const id = activeRoomId.value
    activeRoomId.value = null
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
    netplayWakeState,
    rooms,
    generalMessages,
    activeRoomId,
    activeRoom,
    isHostOfActiveRoom,
    activeRoomMessages,
    pendingJoinCode,
    setPlayerName,
    setNetplayServerUrl,
    saveGlobalNetplayUrl,
    wakeNetplayServer,
    startMultiplayer,
    stopMultiplayer,
    createRoom,
    joinRoom,
    joinRoomByCode,
    markActiveRoomPlaying,
    leaveActiveRoom,
    sendChatMessage,
    sendGeneralMessage,
    getRoomInviteLink,
  }
})
