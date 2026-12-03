import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { ADMIN_EMAILS, isFirebaseConfigured } from '../config/firebaseConfig'
import {
  subscribeAuth,
  loginWithGoogle,
  loginWithEmail,
  registerWithEmail,
  logoutFirebase,
  ensureUserAccessRecord,
  subscribeAccessRequests,
  setUserAccessStatus,
} from '../services/firebaseService'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const accessStatus = ref('guest') // 'guest' | 'pending' | 'approved' | 'admin'
  const accessRequests = ref([])
  const initialized = ref(false)
  const loading = ref(false)
  const errorMsg = ref('')

  const firebaseReady = computed(() => isFirebaseConfigured())
  const isLoggedIn = computed(() => Boolean(user.value))
  const uid = computed(() => user.value?.uid || '')
  const email = computed(() => (user.value?.email || '').toLowerCase())
  const displayName = computed(
    () => user.value?.displayName || user.value?.email?.split('@')[0] || 'Invitado'
  )
  const photoURL = computed(() => user.value?.photoURL || '')

  const isAdmin = computed(() => {
    if (!email.value) return false
    return ADMIN_EMAILS.includes(email.value) || accessStatus.value === 'admin'
  })

  const isApproved = computed(() => isAdmin.value || accessStatus.value === 'approved')

  let unsubAuth = null
  let unsubRequests = null

  function initAuth(onReadyCallback = null) {
    if (unsubAuth) return
    unsubAuth = subscribeAuth(async (fbUser) => {
      if (unsubRequests) {
        unsubRequests()
        unsubRequests = null
      }

      if (!fbUser) {
        user.value = null
        accessStatus.value = 'guest'
        accessRequests.value = []
        initialized.value = true
        if (onReadyCallback) onReadyCallback(null, 'guest')
        return
      }

      const cleanEmail = (fbUser.email || '').toLowerCase()
      user.value = {
        uid: fbUser.uid,
        email: cleanEmail,
        displayName: fbUser.displayName || '',
        photoURL: fbUser.photoURL || '',
      }

      const isAdminEmail = ADMIN_EMAILS.includes(cleanEmail)
      const record = await ensureUserAccessRecord(fbUser, isAdminEmail).catch(() => null)
      accessStatus.value = isAdminEmail ? 'admin' : record?.status || 'pending'

      if (isAdminEmail) {
        unsubRequests = subscribeAccessRequests((list) => {
          accessRequests.value = list
        })
      }

      initialized.value = true
      if (onReadyCallback) onReadyCallback(user.value, accessStatus.value)
    })
  }

  async function signInGoogle() {
    loading.value = true
    errorMsg.value = ''
    try {
      await loginWithGoogle()
    } catch (err) {
      errorMsg.value = err.message || 'No se pudo iniciar sesión con Google.'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function signInEmail(mail, pass) {
    loading.value = true
    errorMsg.value = ''
    try {
      await loginWithEmail(mail, pass)
    } catch (err) {
      errorMsg.value = err.message || 'Credenciales incorrectas.'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function signUpEmail(mail, pass, name) {
    loading.value = true
    errorMsg.value = ''
    try {
      await registerWithEmail(mail, pass, name)
    } catch (err) {
      errorMsg.value = err.message || 'No se pudo crear la cuenta.'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function approveOrRevokeUser(targetUid, nextStatus) {
    await setUserAccessStatus(targetUid, nextStatus)
  }

  async function signOut() {
    await logoutFirebase()
  }

  return {
    user,
    accessStatus,
    accessRequests,
    initialized,
    loading,
    errorMsg,
    firebaseReady,
    isLoggedIn,
    isAdmin,
    isApproved,
    uid,
    email,
    displayName,
    photoURL,
    initAuth,
    signInGoogle,
    signInEmail,
    signUpEmail,
    approveOrRevokeUser,
    signOut,
  }
})
