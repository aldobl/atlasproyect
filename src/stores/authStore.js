import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { ADMIN_EMAILS, isFirebaseConfigured } from '../config/firebaseConfig'
import {
  subscribeAuth,
  loginWithGoogle,
  loginWithEmail,
  registerWithEmail,
  logoutFirebase,
} from '../services/firebaseService'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const initialized = ref(false)
  const loading = ref(false)
  const errorMsg = ref('')
  const firebaseReady = computed(() => isFirebaseConfigured())

  const isLoggedIn = computed(() => Boolean(user.value))
  const uid = computed(() => user.value?.uid || '')
  const displayName = computed(
    () => user.value?.displayName || user.value?.email?.split('@')[0] || 'Invitado'
  )
  const email = computed(() => user.value?.email || '')
  const photoURL = computed(() => user.value?.photoURL || '')

  // Verifica si el correo autenticado en Firebase está en la lista de Administradores
  const isFirebaseAdmin = computed(() => {
    if (!user.value?.email) return false
    if (!ADMIN_EMAILS.length) return false
    return ADMIN_EMAILS.includes(user.value.email.toLowerCase())
  })

  let unsub = null

  function initAuth(onChangeCallback = null) {
    if (unsub) return
    unsub = subscribeAuth((fbUser) => {
      user.value = fbUser
        ? {
            uid: fbUser.uid,
            email: fbUser.email || '',
            displayName: fbUser.displayName || '',
            photoURL: fbUser.photoURL || '',
          }
        : null
      initialized.value = true
      if (onChangeCallback) onChangeCallback(user.value)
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

  async function signOut() {
    await logoutFirebase()
  }

  return {
    user,
    initialized,
    loading,
    errorMsg,
    firebaseReady,
    isLoggedIn,
    uid,
    displayName,
    email,
    photoURL,
    isFirebaseAdmin,
    initAuth,
    signInGoogle,
    signInEmail,
    signUpEmail,
    signOut,
  }
})
