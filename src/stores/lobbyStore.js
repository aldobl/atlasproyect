import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useLobbyStore = defineStore('lobby', () => {
  const playerName = ref(localStorage.getItem('atlas_player_name') || 'Player_1')
  const netplayServerUrl = ref(localStorage.getItem('atlas_netplay_url') || '')
  const currentRoom = ref(null)

  function setPlayerName(name) {
    playerName.value = name.trim() || 'Player_1'
    localStorage.setItem('atlas_player_name', playerName.value)
  }

  function setNetplayServerUrl(url) {
    netplayServerUrl.value = url.trim()
    localStorage.setItem('atlas_netplay_url', netplayServerUrl.value)
  }

  return {
    playerName,
    netplayServerUrl,
    currentRoom,
    setPlayerName,
    setNetplayServerUrl,
  }
})
