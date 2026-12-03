import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  subscribePlatformSettings,
  savePlatformSettingsToCloud,
  subscribeMultiplayerRooms,
  createMultiplayerRoomInCloud,
  joinMultiplayerRoomInCloud,
  leaveMultiplayerRoomInCloud,
  sendRoomChatMessageInCloud,
} from '../services/firebaseService'
import { getCoreForGame } from '../services/coreMapper'
import { useAuthStore } from './authStore'

export const useLobbyStore = defineStore('lobby', () => {
  const auth = useAuthStore()

  const playerName = ref(localStorage.getItem('atlas_player_name') || 'Player_1')
  const customNetplayUrl = ref(localStorage.getItem('atlas_netplay_url') || '')
  const globalNetplayUrl = ref('')

  const rooms = ref([])
  const activeRoomId = ref(null)
  const pendingJoinCode = ref('')

  let unsubSettings = null
  let unsubRooms = null

  const effectiveNetplayUrl = computed(
    () => (customNetplayUrl.value || globalNetplayUrl.value || '').trim()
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
    return Object.values(msgs)
      .filter(Boolean)
      .sort((a, b) => (a.sentAt || 0) - (b.sentAt || 0))
      .slice(-25)
  })

  function setPlayerName(name) {
    playerName.value = name.trim() || 'Player_1'
    localStorage.setItem('atlas_player_name', playerName.value)
  }

  function setNetplayServerUrl(url) {
    customNetplayUrl.value = url.trim()
    localStorage.setItem('atlas_netplay_url', customNetplayUrl.value)
  }

  async function saveGlobalNetplayUrl(url) {
    if (!auth.isAdmin) throw new Error('Solo el Administrador puede guardar el servidor Netplay global.')
    const clean = url.trim().replace(/\/+$/, '')
    await savePlatformSettingsToCloud({ netplayUrl: clean })
    globalNetplayUrl.value = clean
  }

  function startMultiplayer() {
    if (!auth.canAccessCloudCatalog) return

    const params = new URLSearchParams(window.location.search)
    const joinParam = (params.get('join') || '').trim().toUpperCase()
    if (joinParam) pendingJoinCode.value = joinParam

    if (!unsubSettings) {
      unsubSettings = subscribePlatformSettings((settings) => {
        globalNetplayUrl.value = (settings?.netplayUrl || '').trim()
      })
    }
    if (!unsubRooms) {
      unsubRooms = subscribeMultiplayerRooms((list) => {
        rooms.value = list
      })
    }
  }

  function stopMultiplayer() {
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
    rooms.value = []
  }

  async function createRoom(game, roomName = '') {
    if (!auth.canAccessCloudCatalog) throw new Error('Necesitas una cuenta aprobada para crear salas 2P.')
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
    return room
  }

  async function joinRoom(room) {
    if (!auth.canAccessCloudCatalog) throw new Error('Necesitas una cuenta aprobada para unirte a una sala 2P.')
    if (!room?.id) throw new Error('Sala no disponible.')
    if (room.hostUid !== auth.uid) {
      await joinMultiplayerRoomInCloud(room.id, {
        uid: auth.uid,
        displayName: auth.displayName,
        photoURL: auth.photoURL,
      })
    }
    activeRoomId.value = room.id
    pendingJoinCode.value = ''
    return room
  }

  async function joinRoomByCode(code) {
    const clean = code.trim().toUpperCase()
    const found = rooms.value.find((r) => (r.code || '').toUpperCase() === clean)
    if (!found) throw new Error(`No existe ninguna sala activa con el código "${clean}".`)
    return await joinRoom(found)
  }

  async function leaveActiveRoom() {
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
    rooms,
    activeRoomId,
    activeRoom,
    isHostOfActiveRoom,
    activeRoomMessages,
    pendingJoinCode,
    setPlayerName,
    setNetplayServerUrl,
    saveGlobalNetplayUrl,
    startMultiplayer,
    stopMultiplayer,
    createRoom,
    joinRoom,
    joinRoomByCode,
    leaveActiveRoom,
    sendChatMessage,
    getRoomInviteLink,
  }
})
