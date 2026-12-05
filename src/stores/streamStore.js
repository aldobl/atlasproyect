import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { subscribeLiveStreams, sendStreamChatMessageInCloud } from '../services/firebaseService'
import { useAuthStore } from './authStore'
import { useLobbyStore } from './lobbyStore'

export const useStreamStore = defineStore('stream', () => {
  const auth = useAuthStore()
  const lobby = useLobbyStore()

  const liveStreams = ref([])
  const watchingHostUid = ref(null)
  const isBroadcasting = ref(false)
  const myViewerCount = ref(0)

  let unsubStreams = null
  let watcherInitialized = false

  const watchingStream = computed(
    () => liveStreams.value.find((s) => s.hostUid === watchingHostUid.value) || null
  )

  const otherLiveStreams = computed(
    () => liveStreams.value.filter((s) => s.hostUid !== auth.uid)
  )

  function syncSubscription() {
    if (!lobby.canUseStreaming) {
      if (unsubStreams) {
        unsubStreams()
        unsubStreams = null
      }
      liveStreams.value = []
      watchingHostUid.value = null
      return
    }
    if (!unsubStreams) {
      unsubStreams = subscribeLiveStreams((list) => {
        liveStreams.value = list
      })
    }
  }

  function startStreamWatcher() {
    if (!watcherInitialized) {
      watcherInitialized = true
      watch(() => lobby.canUseStreaming, () => syncSubscription())
    }
    syncSubscription()
  }

  function stopStreamWatcher() {
    if (unsubStreams) {
      unsubStreams()
      unsubStreams = null
    }
    liveStreams.value = []
    watchingHostUid.value = null
    isBroadcasting.value = false
    myViewerCount.value = 0
  }

  function openSpectator(hostUid) {
    if (!lobby.canUseStreaming) return
    watchingHostUid.value = hostUid
  }

  function closeSpectator() {
    watchingHostUid.value = null
  }

  async function sendStreamMessage(hostUid, text) {
    if (!auth.uid || !hostUid || !text.trim()) return
    await sendStreamChatMessageInCloud(
      hostUid,
      { uid: auth.uid, displayName: auth.displayName },
      text
    )
  }

  return {
    liveStreams,
    otherLiveStreams,
    watchingHostUid,
    watchingStream,
    isBroadcasting,
    myViewerCount,
    startStreamWatcher,
    stopStreamWatcher,
    openSpectator,
    closeSpectator,
    sendStreamMessage,
  }
})
