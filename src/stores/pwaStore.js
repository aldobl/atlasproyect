import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const usePwaStore = defineStore('pwa', () => {
  const deferredPrompt = ref(null)
  const isStandalone = ref(false)
  const initialized = ref(false)

  const canPromptInstall = computed(() => Boolean(deferredPrompt.value) && !isStandalone.value)

  function initPwa() {
    if (initialized.value || typeof window === 'undefined') return
    initialized.value = true

    isStandalone.value =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault()
      deferredPrompt.value = e
    })

    window.addEventListener('appinstalled', () => {
      deferredPrompt.value = null
      isStandalone.value = true
    })
  }

  async function installApp() {
    if (!deferredPrompt.value) return false
    deferredPrompt.value.prompt()
    const choice = await deferredPrompt.value.userChoice.catch(() => ({ outcome: 'dismissed' }))
    if (choice?.outcome === 'accepted') {
      deferredPrompt.value = null
      return true
    }
    return false
  }

  return {
    deferredPrompt,
    isStandalone,
    canPromptInstall,
    initPwa,
    installApp,
  }
})
