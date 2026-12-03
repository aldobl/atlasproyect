import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { ADMIN_EMAILS, isFirebaseConfigured } from '../config/firebaseConfig'
import {
  subscribeAuth,
  loginWithGoogle,
  loginWithEmail,
  registerWithEmail,
  logoutFirebase,
  checkEmailPreAuthorized,
  loadMyAccessRecord,
  subscribeMyAccessRecord,
  registerUserAccessRecord,
  subscribeAllAccessUsers,
  setUserAccessStatus,
  removeUserAccessRecord,
  subscribeAllowedEmails,
  addAllowedEmailToCloud,
  removeAllowedEmailFromCloud,
} from '../services/firebaseService'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  // 'guest' | 'unrequested' | 'pending' | 'approved' | 'rejected' | 'admin'
  const accessStatus = ref('guest')
  const accessRecord = ref(null)

  // Datos exclusivos del Administrador
  const accessUsers = ref([])
  const allowedEmails = ref([])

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

  // SOLO los correos listados en ADMIN_EMAILS tienen rol Administrador
  const isAdmin = computed(() => {
    if (!email.value) return false
    return ADMIN_EMAILS.includes(email.value)
  })

  const isApproved = computed(() => isAdmin.value || accessStatus.value === 'approved')
  const canAccessCloudCatalog = computed(() => firebaseReady.value && isLoggedIn.value && isApproved.value)

  const pendingRequests = computed(() =>
    accessUsers.value.filter((u) => u.status === 'pending' && !ADMIN_EMAILS.includes((u.email || '').toLowerCase()))
  )

  const approvedPlayers = computed(() =>
    accessUsers.value.filter((u) => u.status === 'approved' && !ADMIN_EMAILS.includes((u.email || '').toLowerCase()))
  )

  const rejectedUsers = computed(() =>
    accessUsers.value.filter((u) => u.status === 'rejected')
  )

  const roleBadge = computed(() => {
    if (!isLoggedIn.value) {
      return {
        label: 'Invitado',
        classes: 'border-zinc-700 bg-zinc-900 text-zinc-400',
      }
    }
    if (isAdmin.value) {
      return {
        label: 'Admin',
        classes: 'border-amber-400/60 bg-amber-500/20 text-amber-300',
      }
    }
    if (accessStatus.value === 'approved') {
      return {
        label: 'Jugador',
        classes: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
      }
    }
    if (accessStatus.value === 'rejected') {
      return {
        label: 'Sin acceso',
        classes: 'border-red-500/50 bg-red-500/15 text-red-300',
      }
    }
    return {
      label: 'Pendiente',
      classes: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
    }
  })

  let unsubAuth = null
  let unsubMyAccess = null
  let unsubAllUsers = null
  let unsubAllowed = null

  function cleanupSubscriptions() {
    if (unsubMyAccess) {
      unsubMyAccess()
      unsubMyAccess = null
    }
    if (unsubAllUsers) {
      unsubAllUsers()
      unsubAllUsers = null
    }
    if (unsubAllowed) {
      unsubAllowed()
      unsubAllowed = null
    }
  }

  function initAuth(onAccessChange = null) {
    if (unsubAuth) return

    unsubAuth = subscribeAuth(async (fbUser) => {
      cleanupSubscriptions()

      if (!fbUser) {
        user.value = null
        accessStatus.value = 'guest'
        accessRecord.value = null
        accessUsers.value = []
        allowedEmails.value = []
        initialized.value = true
        if (onAccessChange) onAccessChange({ user: null, status: 'guest', canAccess: false })
        return
      }

      const cleanEmail = (fbUser.email || '').trim().toLowerCase()
      user.value = {
        uid: fbUser.uid,
        email: cleanEmail,
        displayName: fbUser.displayName || '',
        photoURL: fbUser.photoURL || '',
      }

      // 1. Si es Administrador
      if (ADMIN_EMAILS.includes(cleanEmail)) {
        accessStatus.value = 'admin'
        accessRecord.value = { status: 'admin', email: cleanEmail }
        initialized.value = true

        // Registra su propia ficha de admin para referencia si no existe
        loadMyAccessRecord(fbUser.uid)
          .then((existing) => {
            if (!existing) {
              registerUserAccessRecord(fbUser, { status: 'approved', note: 'Administrador' }).catch(() => {})
            }
          })
          .catch(() => {})

        unsubAllUsers = subscribeAllAccessUsers((list) => {
          accessUsers.value = list
        })
        unsubAllowed = subscribeAllowedEmails((list) => {
          allowedEmails.value = list
        })

        if (onAccessChange) onAccessChange({ user: user.value, status: 'admin', canAccess: true })
        return
      }

      // 2. Si es un jugador normal: revisa su ficha o si fue pre-autorizado por correo
      try {
        const existing = await loadMyAccessRecord(fbUser.uid)
        if (!existing) {
          const preAuthorized = await checkEmailPreAuthorized(cleanEmail)
          if (preAuthorized) {
            await registerUserAccessRecord(fbUser, {
              status: 'approved',
              note: 'Pre-autorizado por invitación',
            })
          }
        }
      } catch {}

      // Escucha en tiempo real cambios de estado (si el Admin aprueba, se desbloquea al instante)
      unsubMyAccess = subscribeMyAccessRecord(fbUser.uid, (rec) => {
        accessRecord.value = rec
        if (!rec) {
          accessStatus.value = 'unrequested'
        } else {
          accessStatus.value = rec.status || 'pending'
        }
        initialized.value = true
        if (onAccessChange) {
          onAccessChange({
            user: user.value,
            status: accessStatus.value,
            canAccess: accessStatus.value === 'approved',
          })
        }
      })
    })
  }

  async function requestAccess(note = '') {
    if (!user.value) throw new Error('Inicia sesión primero.')
    loading.value = true
    errorMsg.value = ''
    try {
      const preAuthorized = await checkEmailPreAuthorized(user.value.email)
      const rec = await registerUserAccessRecord(user.value, {
        status: preAuthorized ? 'approved' : 'pending',
        note: preAuthorized ? 'Pre-autorizado por invitación' : note,
      })
      accessRecord.value = rec
      accessStatus.value = rec.status
      return rec
    } catch (err) {
      errorMsg.value = err.message || 'No se pudo enviar la solicitud. Revisa las reglas de Realtime Database.'
      throw err
    } finally {
      loading.value = false
    }
  }

  // Acciones exclusivas del Administrador
  async function approveUser(targetUid) {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede aprobar usuarios.')
    await setUserAccessStatus(targetUid, 'approved')
  }

  async function rejectUser(targetUid) {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede rechazar solicitudes.')
    await setUserAccessStatus(targetUid, 'rejected')
  }

  async function revokeUser(targetUid) {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede revocar accesos.')
    await setUserAccessStatus(targetUid, 'rejected')
  }

  async function deleteUserRecord(targetUid) {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede eliminar registros.')
    await removeUserAccessRecord(targetUid)
  }

  async function inviteEmail(rawEmail, note = '') {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede autorizar correos.')
    await addAllowedEmailToCloud(rawEmail, { invitedBy: email.value, note })
  }

  async function revokeInvitedEmail(rawEmail) {
    if (!isAdmin.value) throw new Error('Solo el Administrador puede quitar correos.')
    await removeAllowedEmailFromCloud(rawEmail)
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
    cleanupSubscriptions()
    await logoutFirebase()
  }

  return {
    user,
    accessStatus,
    accessRecord,
    accessUsers,
    allowedEmails,
    pendingRequests,
    approvedPlayers,
    rejectedUsers,
    initialized,
    loading,
    errorMsg,
    firebaseReady,
    isLoggedIn,
    uid,
    email,
    displayName,
    photoURL,
    isAdmin,
    isApproved,
    canAccessCloudCatalog,
    roleBadge,
    initAuth,
    requestAccess,
    approveUser,
    rejectUser,
    revokeUser,
    deleteUserRecord,
    inviteEmail,
    revokeInvitedEmail,
    signInGoogle,
    signInEmail,
    signUpEmail,
    signOut,
  }
})
