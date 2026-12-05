import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { ADMIN_EMAILS, isFirebaseConfigured } from '../config/firebaseConfig'
import { detectDeviceProfile } from '../services/hardwareService'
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
  startPresenceTracking,
  updatePresenceGame,
  stopPresenceTracking,
  subscribeAllPresence,
  subscribeFeedback,
  updateFeedbackStatusInCloud,
  deleteFeedbackInCloud,
} from '../services/firebaseService'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  // 'loading' | 'guest' | 'unrequested' | 'pending' | 'approved' | 'rejected' | 'admin'
  const accessStatus = ref('loading')
  const accessRecord = ref(null)

  // Datos exclusivos del Administrador
  const accessUsers = ref([])
  const allowedEmails = ref([])
  const presenceList = ref([])
  const feedbackList = ref([])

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

  const onlineUsers = computed(() => presenceList.value.filter((p) => p.online))
  const openFeedbackCount = computed(() => feedbackList.value.filter((f) => f.status !== 'resolved').length)
  const presenceByUid = computed(() => {
    const map = {}
    for (const p of presenceList.value) {
      if (p?.uid) map[p.uid] = p
    }
    return map
  })

  const roleBadge = computed(() => {
    if (!initialized.value) {
      return {
        label: '...',
        classes: 'border-zinc-800 bg-zinc-900 text-zinc-500 animate-pulse',
      }
    }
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
  let unsubPresence = null
  let unsubFeedback = null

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
    if (unsubPresence) {
      unsubPresence()
      unsubPresence = null
    }
    if (unsubFeedback) {
      unsubFeedback()
      unsubFeedback = null
    }
  }

  function initAuth(onAccessChange = null) {
    if (unsubAuth) return
    const deviceLabel = detectDeviceProfile().label

    unsubAuth = subscribeAuth(async (fbUser) => {
      cleanupSubscriptions()

      if (!fbUser) {
        await stopPresenceTracking(true)
        user.value = null
        accessStatus.value = 'guest'
        accessRecord.value = null
        accessUsers.value = []
        allowedEmails.value = []
        presenceList.value = []
        feedbackList.value = []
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

        startPresenceTracking(user.value, { role: 'admin', device: deviceLabel })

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
        unsubPresence = subscribeAllPresence((list) => {
          presenceList.value = list
        })
        unsubFeedback = subscribeFeedback((list) => {
          feedbackList.value = list
        })

        if (onAccessChange) onAccessChange({ user: user.value, status: 'admin', canAccess: true })
        return
      }

      // 2. Jugador normal: primero revisa pre-autorización ANTES de marcar initialized = true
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

      unsubMyAccess = subscribeMyAccessRecord(fbUser.uid, (rec) => {
        accessRecord.value = rec
        const resolvedStatus = !rec ? 'unrequested' : rec.status || 'pending'
        accessStatus.value = resolvedStatus
        initialized.value = true

        startPresenceTracking(user.value, {
          role: resolvedStatus === 'approved' ? 'player' : resolvedStatus,
          device: deviceLabel,
        })

        if (onAccessChange) {
          onAccessChange({
            user: user.value,
            status: resolvedStatus,
            canAccess: resolvedStatus === 'approved',
          })
        }
      })
    })
  }

  function reportPlayingGame(game = null) {
    if (!uid.value) return
    updatePresenceGame(uid.value, game)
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

  async function setFeedbackStatus(id, status) {
    if (!isAdmin.value) return
    await updateFeedbackStatusInCloud(id, status)
  }

  async function removeFeedback(id) {
    if (!isAdmin.value) return
    await deleteFeedbackInCloud(id)
  }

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
    await stopPresenceTracking(true)
    cleanupSubscriptions()
    await logoutFirebase()
  }

  return {
    user,
    accessStatus,
    accessRecord,
    accessUsers,
    allowedEmails,
    presenceList,
    feedbackList,
    openFeedbackCount,
    onlineUsers,
    presenceByUid,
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
    reportPlayingGame,
    requestAccess,
    setFeedbackStatus,
    removeFeedback,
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
