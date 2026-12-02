import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useLobbyStore = defineStore('lobby', () => {
  const playerName = ref(localStorage.getItem('arcade_player_name') || 'Player_1')
  const netplayServerUrl = ref(localStorage.getItem('arcade_netplay_url') || '')
  const currentRoom = ref(null)

  function setPlayerName(name) {
    playerName.value = name.trim() || 'Player_1'
    localStorage.setItem('arcade_player_name', playerName.value)
  }

  function setNetplayServerUrl(url) {
    netplayServerUrl.value = url.trim()
    localStorage.setItem('arcade_netplay_url', netplayServerUrl.value)
  }

  function createLocalLobby(roomName, gameTitle = 'Sala Libre') {
    currentRoom.value = {
      id: Math.random().toString(36).substring(2, 8).toUpperCase(),
      name: roomName || `Sala de ${playerName.value}`,
      host: playerName.value,
      gameTitle,
      players: [playerName.value],
      status: 'waiting',
    }
  }

  function leaveLobby() {
    currentRoom.value = null
  }

  return {
    playerName,
    netplayServerUrl,
    currentRoom,
    setPlayerName,
    setNetplayServerUrl,
    createLocalLobby,
    leaveLobby,
  }
})
