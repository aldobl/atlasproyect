import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  subscribeGameStats,
  subscribeUserStats,
  recordGameStatInCloud,
  recordUserStatInCloud,
} from '../services/firebaseService'
import { useAuthStore } from './authStore'

export const useStatsStore = defineStore('stats', () => {
  const auth = useAuthStore()

  const gameStats = ref([])
  const userStats = ref([])

  let unsubGames = null
  let unsubUsers = null

  const gameStatsById = computed(() => {
    const map = {}
    for (const item of gameStats.value) {
      if (item?.gameId) map[item.gameId] = item
    }
    return map
  })

  const myStats = computed(
    () => userStats.value.find((u) => u.uid === auth.uid) || null
  )

  function startStats() {
    if (!auth.canAccessCloudCatalog) return
    if (!unsubGames) {
      unsubGames = subscribeGameStats((list) => {
        gameStats.value = list
      })
    }
    if (!unsubUsers) {
      unsubUsers = subscribeUserStats((list) => {
        userStats.value = list
      })
    }
  }

  function stopStats() {
    if (unsubGames) {
      unsubGames()
      unsubGames = null
    }
    if (unsubUsers) {
      unsubUsers()
      unsubUsers = null
    }
    gameStats.value = []
    userStats.value = []
  }

  async function trackPlayStart(game) {
    if (!auth.canAccessCloudCatalog || !game || game.isLocal) return
    await Promise.all([
      recordGameStatInCloud({ game, addPlays: 1, addSeconds: 0 }),
      recordUserStatInCloud({
        user: { uid: auth.uid, displayName: auth.displayName, photoURL: auth.photoURL },
        game,
        addPlays: 1,
        addSeconds: 0,
      }),
    ])
  }

  async function trackPlayTime(game, seconds) {
    if (!auth.canAccessCloudCatalog || !game || game.isLocal) return
    const cleanSec = Math.floor(Number(seconds) || 0)
    if (cleanSec < 5) return
    await Promise.all([
      recordGameStatInCloud({ game, addPlays: 0, addSeconds: cleanSec }),
      recordUserStatInCloud({
        user: { uid: auth.uid, displayName: auth.displayName, photoURL: auth.photoURL },
        game,
        addPlays: 0,
        addSeconds: cleanSec,
      }),
    ])
  }

  function formatDuration(totalSeconds = 0) {
    const s = Math.max(0, Math.floor(Number(totalSeconds) || 0))
    if (s < 60) return `${s}s`
    const mins = Math.floor(s / 60)
    if (mins < 60) return `${mins} min`
    const hours = Math.floor(mins / 60)
    const remMins = mins % 60
    return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`
  }

  return {
    gameStats,
    userStats,
    gameStatsById,
    myStats,
    startStats,
    stopStats,
    trackPlayStart,
    trackPlayTime,
    formatDuration,
  }
})
