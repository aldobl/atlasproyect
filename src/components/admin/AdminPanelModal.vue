<script setup>
import { ref, reactive, watch } from 'vue'
import {
  X,
  ShieldCheck,
  LogOut,
  Cloud,
  Lock,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Server,
  FileJson,
  Copy,
  Check,
  Users,
  UserPlus,
  UserCheck,
  UserX,
  Mail,
  Radio,
  Gamepad2,
  Clock,
  UploadCloud,
  Globe,
  ImagePlus,
  AlertTriangle,
  Zap,
  RefreshCw,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Sliders,
} from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'
import { useLobbyStore } from '../../stores/lobbyStore'
import { SYSTEMS } from '../../services/coreMapper'
import { inspectRomFile } from '../../services/zipInspector'
import { compressCoverImage } from '../../services/romSourceService'
import { formatBytes } from '../../services/offlineRomService'

const emit = defineEmits(['close'])
const library = useLibraryStore()
const auth = useAuthStore()
const lobby = useLobbyStore()

const activeTab = ref('live') // 'live' | 'users' | 'feedback' | 'sources' | 'keys' | 'upload'
const globalNetplayInput = ref(lobby.globalNetplayUrl || '')
const selectedMpMode = ref(lobby.adminMultiplayerMode || 'netplay')
const selectedAutoNetplay = ref(lobby.adminAutoNetplay !== false)
const savingNetplay = ref(false)

watch(
  () => lobby.globalNetplayUrl,
  (val) => {
    if (val && !globalNetplayInput.value) globalNetplayInput.value = val
  }
)
watch(
  () => lobby.adminMultiplayerMode,
  (val) => {
    selectedMpMode.value = val || 'netplay'
  }
)
watch(
  () => lobby.adminAutoNetplay,
  (val) => {
    selectedAutoNetplay.value = val !== false
  }
)

// Estado subida de ROM directa a R2
const uploadForm = reactive({
  workerUrl: library.workerSources[0]?.url || '',
  system: 'arcade',
  title: '',
  hidden: false,
})
const selectedRomFile = ref(null)
const selectedCoverBlob = ref(null)
const selectedCoverPreview = ref('')
const romWarning = ref('')
const uploadProgress = ref(0)
const uploadingRom = ref(false)
const keyInput = ref('')
const selectedWorkerForKey = ref('')
const checking = ref(false)
const addingSource = ref(false)
const invitingEmail = ref(false)
const statusMsg = ref('')
const errorMsg = ref('')
const copiedText = ref('')

const inviteForm = reactive({
  email: '',
  note: '',
})

const newSource = reactive({
  name: '',
  url: '',
  type: 'worker',
  tag: '',
  saveGlobally: true,
})

function formatLastSeen(ts) {
  if (!ts) return 'Sin registro'
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000))
  if (diffSec < 60) return 'Hace un momento'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `Hace ${diffMin} min`
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `Hace ${diffHours} h`
  const d = new Date(Number(ts))
  return d.toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}


async function handleSelectRomToUpload(e) {
  const file = e.target.files?.[0]
  if (!file) return
  selectedRomFile.value = file
  romWarning.value = ''
  const info = await inspectRomFile(file)
  if (info.warning) romWarning.value = info.warning
  if (info.system && uploadForm.system !== 'bios') {
    uploadForm.system = info.system
  }
  if (!uploadForm.title) {
    uploadForm.title = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')
  }
}

async function handleSelectUploadCover(e) {
  const file = e.target.files?.[0]
  if (!file) return
  try {
    const { dataUrl, blob } = await compressCoverImage(file, 420, 0.84)
    selectedCoverPreview.value = dataUrl
    selectedCoverBlob.value = blob
  } catch (err) {
    errorMsg.value = err.message
  }
}

async function handleUploadRom() {
  if (!selectedRomFile.value) return
  const targetWorker = uploadForm.workerUrl || library.workerSources[0]?.url || ''
  if (!targetWorker) {
    errorMsg.value = 'Conecta primero un Cloudflare Worker en la pestaña Fuentes.'
    return
  }
  uploadingRom.value = true
  uploadProgress.value = 1
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    const res = await library.uploadRomToWorker({
      workerUrl: targetWorker,
      system: uploadForm.system,
      file: selectedRomFile.value,
      title: uploadForm.title,
      hidden: uploadForm.hidden,
      coverBlob: selectedCoverBlob.value,
      onProgress: (pct) => {
        uploadProgress.value = pct
      },
    })
    statusMsg.value = `¡Subido a Cloudflare R2! Archivo: ${res.key}. El catálogo se actualizó al instante.`
    selectedRomFile.value = null
    selectedCoverBlob.value = null
    selectedCoverPreview.value = ''
    uploadForm.title = ''
    uploadForm.hidden = false
    uploadProgress.value = 0
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    uploadingRom.value = false
  }
}


async function handleUpdateFeatureFlags(patch) {
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    await lobby.saveFeatureFlags(patch)
    statusMsg.value = 'Funciones de la plataforma actualizadas para todos los usuarios.'
  } catch (err) {
    errorMsg.value = err.message
  }
}

async function handleSelectMultiplayerMode(mode) {
  selectedMpMode.value = mode
  savingNetplay.value = true
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    await lobby.saveGlobalMultiplayerMode(mode)
    statusMsg.value =
      mode === 'netplay'
        ? 'Motor 2P cambiado a Render Netplay (60 FPS + Audio nativo) para todos los jugadores.'
        : 'Motor 2P cambiado a 2P Directo WebRTC (1 clic sin servidor externo) para todos los jugadores.'
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    savingNetplay.value = false
  }
}

async function handleToggleAutoNetplay(checked) {
  selectedAutoNetplay.value = checked
  try {
    await lobby.saveGlobalAutoNetplay(checked)
    statusMsg.value = checked
      ? 'Auto-Netplay activado: P1 crea y P2 se une solos al lanzar la sala.'
      : 'Auto-Netplay desactivado: los jugadores conectarán con el botón "Conectar 2P".'
  } catch (err) {
    errorMsg.value = err.message
  }
}

async function handleSaveGlobalNetplay() {
  savingNetplay.value = true
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    await lobby.saveGlobalMultiplayerSettings({
      mode: selectedMpMode.value,
      netplayUrl: globalNetplayInput.value,
      autoNetplay: selectedAutoNetplay.value,
    })
    statusMsg.value = 'Configuración de Motor 2P y servidor Render guardada globalmente.'
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    savingNetplay.value = false
  }
}

async function handleInviteEmail() {
  if (!inviteForm.email.trim()) return
  invitingEmail.value = true
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    await auth.inviteEmail(inviteForm.email, inviteForm.note)
    statusMsg.value = `Correo autorizado: ${inviteForm.email.trim().toLowerCase()}. Podrá entrar directo al iniciar sesión.`
    inviteForm.email = ''
    inviteForm.note = ''
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    invitingEmail.value = false
  }
}

async function handleApprove(u) {
  errorMsg.value = ''
  try {
    await auth.approveUser(u.uid)
    statusMsg.value = `Acceso aprobado para ${u.email}.`
  } catch (err) {
    errorMsg.value = err.message
  }
}

async function handleReject(u) {
  errorMsg.value = ''
  try {
    await auth.rejectUser(u.uid)
    statusMsg.value = `Acceso revocado/rechazado para ${u.email}.`
  } catch (err) {
    errorMsg.value = err.message
  }
}

async function handleUnlockKey() {
  if (!keyInput.value.trim()) return
  checking.value = true
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    const count = await library.unlockWorkerAdmin(keyInput.value.trim(), selectedWorkerForKey.value)
    statusMsg.value = `Edición R2 desbloqueada en ${count} Worker(s). Ya puedes editar fichas y subir carátulas.`
    keyInput.value = ''
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    checking.value = false
  }
}

async function handleAddSource() {
  if (!newSource.url.trim()) return
  addingSource.value = true
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    const res = await library.addSource({
      name: newSource.name,
      url: newSource.url,
      type: newSource.type,
      tag: newSource.tag,
      saveGlobally: Boolean(newSource.saveGlobally && auth.firebaseReady),
    })
    statusMsg.value = `Fuente "${res.entry.name}" conectada (${res.count} juegos) y disponible de inmediato en el Hub.`
    newSource.name = ''
    newSource.url = ''
    newSource.tag = ''
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    addingSource.value = false
  }
}

async function copyAppLink() {
  const url = `${window.location.origin}${window.location.pathname}`
  await navigator.clipboard.writeText(url)
  copiedText.value = 'app-link'
  setTimeout(() => (copiedText.value = ''), 1800)
}

async function copySourceUrl(url) {
  await navigator.clipboard.writeText(url)
  copiedText.value = url
  setTimeout(() => (copiedText.value = ''), 1800)
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div>
          <h2 class="text-lg font-bold text-white flex items-center gap-2">
            <ShieldCheck class="h-5 w-5 text-amber-400" />
            Panel Administrador — AtlasProyect
          </h2>
          <p class="text-[11px] text-zinc-400">
            Lobby en vivo, aprobación por correo, múltiples Workers R2 y claves.
          </p>
        </div>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Pestañas -->
      <div class="grid grid-cols-3 sm:grid-cols-6 gap-1 rounded-xl bg-zinc-900 p-1 text-[11px]">
        <button
          @click="activeTab = 'live'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'live' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          <Radio class="h-3.5 w-3.5" /> En Vivo
          <span class="rounded-full bg-emerald-500/25 px-1.5 text-[10px] font-black text-emerald-300">
            {{ auth.onlineUsers.length }}
          </span>
        </button>

        <button
          @click="activeTab = 'users'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'users' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          <Users class="h-3.5 w-3.5" /> Usuarios
          <span
            v-if="auth.pendingRequests.length"
            class="rounded-full bg-red-500 px-1.5 text-[10px] font-black text-white"
          >
            {{ auth.pendingRequests.length }}
          </span>
        </button>

        <button
          @click="activeTab = 'feedback'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'feedback' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          <MessageSquarePlus class="h-3.5 w-3.5 hidden sm:inline" /> Feedback
          <span
            v-if="auth.openFeedbackCount"
            class="rounded-full bg-cyan-400 px-1.5 text-[10px] font-black text-zinc-950"
          >
            {{ auth.openFeedbackCount }}
          </span>
        </button>

        <button
          @click="activeTab = 'sources'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer', activeTab === 'sources' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Plataforma
        </button>

        <button
          @click="activeTab = 'keys'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer', activeTab === 'keys' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Clave R2
        </button>

        <button
          @click="activeTab = 'upload'"
          :class="['col-span-2 sm:col-span-1 rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'upload' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          <UploadCloud class="h-3.5 w-3.5" /> Subir ROM
        </button>
      </div>

      <!-- TAB 0: LOBBY EN VIVO (USUARIOS ACTIVOS + ÚLTIMA CONEXIÓN) -->
      <div v-if="activeTab === 'live'" class="space-y-4">
        <div class="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
          <div class="flex items-center gap-2.5">
            <span class="relative flex h-3 w-3">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-3 w-3 bg-emerald-400"></span>
            </span>
            <div>
              <p class="text-xs font-bold text-white">
                {{ auth.onlineUsers.length }} conectado(s) ahora mismo
              </p>
              <p class="text-[11px] text-emerald-200/80">
                Actualización en tiempo real vía Firebase Presence
              </p>
            </div>
          </div>
          <span class="text-xs font-mono text-zinc-400">{{ auth.presenceList.length }} registrados</span>
        </div>

        <div v-if="!auth.presenceList.length" class="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          Todavía no hay actividad registrada. Recuerda publicar las reglas actualizadas de <code class="text-zinc-300">presence</code> en Firebase Realtime Database.
        </div>

        <div v-else class="space-y-2">
          <div
            v-for="p in auth.presenceList"
            :key="p.uid"
            :class="[
              'flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border p-3',
              p.online ? 'border-emerald-500/30 bg-zinc-900/90' : 'border-zinc-800/80 bg-zinc-900/40',
            ]"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="relative shrink-0">
                <img
                  v-if="p.photoURL"
                  :src="p.photoURL"
                  :alt="p.displayName"
                  class="h-9 w-9 rounded-full object-cover border border-zinc-700"
                />
                <div v-else class="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 font-black text-xs text-zinc-200">
                  {{ (p.displayName || '?').charAt(0).toUpperCase() }}
                </div>
                <span
                  :class="[
                    'absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-zinc-950',
                    p.online ? 'bg-emerald-400' : 'bg-zinc-600',
                  ]"
                ></span>
              </div>

              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <p class="truncate text-xs font-bold text-white">{{ p.displayName }}</p>
                  <span class="rounded bg-zinc-800 px-1.5 py-0.2 text-[9px] font-bold uppercase text-zinc-400">
                    {{ p.role === 'admin' ? 'Admin' : 'Jugador' }}
                  </span>
                </div>
                <p class="truncate text-[11px] text-zinc-400">{{ p.email }}</p>
                <p v-if="p.device" class="text-[10px] text-zinc-500">{{ p.device }}</p>
              </div>
            </div>

            <div class="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
              <span
                v-if="p.online && p.currentGame"
                class="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-300"
              >
                <Gamepad2 class="h-3.5 w-3.5" /> {{ p.currentGame.title }}
              </span>
              <span
                v-else-if="p.online"
                class="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300"
              >
                En el catálogo
              </span>
              <span
                v-else
                class="inline-flex items-center gap-1 text-[11px] text-zinc-400"
              >
                <Clock class="h-3 w-3 text-zinc-500" /> {{ formatLastSeen(p.lastSeen) }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- TAB 1: USUARIOS, SOLICITUDES Y CORREOS PERMITIDOS -->
      <div v-if="activeTab === 'users'" class="space-y-5">
        <form @submit.prevent="handleInviteEmail" class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <UserPlus class="h-4 w-4" /> Autorizar correo (Invitación directa)
            </p>
            <button
              type="button"
              @click="copyAppLink"
              class="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-700 cursor-pointer"
            >
              <Check v-if="copiedText === 'app-link'" class="h-3 w-3 text-emerald-400" />
              <Copy v-else class="h-3 w-3" />
              {{ copiedText === 'app-link' ? 'Link copiado' : 'Copiar link del salón' }}
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              v-model="inviteForm.email"
              type="email"
              required
              placeholder="correo-amigo@gmail.com"
              class="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
            <div class="flex gap-2">
              <input
                v-model="inviteForm.note"
                type="text"
                placeholder="Nota (ej: Amigo trabajo)"
                class="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                :disabled="invitingEmail"
                class="rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-black text-zinc-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
              >
                Permitir
              </button>
            </div>
          </div>
        </form>

        <!-- Solicitudes Pendientes -->
        <div class="space-y-2">
          <p class="text-xs font-bold uppercase tracking-wider text-amber-300">
            Solicitudes Pendientes ({{ auth.pendingRequests.length }})
          </p>

          <div v-if="!auth.pendingRequests.length" class="rounded-xl border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
            No hay solicitudes pendientes por revisar.
          </div>

          <div
            v-for="u in auth.pendingRequests"
            :key="u.uid"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3"
          >
            <div class="min-w-0">
              <p class="text-xs font-bold text-white truncate">{{ u.displayName }} <span class="font-normal text-zinc-400">({{ u.email }})</span></p>
              <p v-if="u.note" class="text-[11px] text-amber-200/80 mt-0.5">"{{ u.note }}"</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                @click="handleApprove(u)"
                class="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-black text-zinc-950 hover:bg-emerald-400 cursor-pointer"
              >
                <UserCheck class="h-3.5 w-3.5" /> Aprobar
              </button>
              <button
                @click="handleReject(u)"
                class="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/20 cursor-pointer"
              >
                <UserX class="h-3.5 w-3.5" /> Rechazar
              </button>
            </div>
          </div>
        </div>

        <!-- Jugadores Aprobados -->
        <div class="space-y-2">
          <p class="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Jugadores Aprobados ({{ auth.approvedPlayers.length }})
          </p>
          <div v-if="!auth.approvedPlayers.length" class="text-xs text-zinc-500">
            Aún no hay otros jugadores aprobados.
          </div>
          <div
            v-for="u in auth.approvedPlayers"
            :key="u.uid"
            class="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span
                  :class="['h-2 w-2 rounded-full shrink-0', auth.presenceByUid[u.uid]?.online ? 'bg-emerald-400' : 'bg-zinc-600']"
                ></span>
                <p class="text-xs font-bold text-white truncate">{{ u.displayName }}</p>
              </div>
              <p class="text-[11px] text-zinc-400 truncate">
                {{ u.email }} ·
                <span class="text-zinc-500">
                  {{ auth.presenceByUid[u.uid]?.online ? 'En línea' : formatLastSeen(auth.presenceByUid[u.uid]?.lastSeen) }}
                </span>
              </p>
            </div>
            <button
              @click="handleReject(u)"
              class="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-red-500/40 hover:text-red-300 cursor-pointer"
            >
              Revocar
            </button>
          </div>
        </div>

        <!-- Correos Pre-autorizados -->
        <div v-if="auth.allowedEmails.length" class="space-y-2 pt-2 border-t border-zinc-800">
          <p class="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Mail class="h-3.5 w-3.5 text-cyan-400" /> Correos Pre-autorizados ({{ auth.allowedEmails.length }})
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div
              v-for="item in auth.allowedEmails"
              :key="item.emailKey"
              class="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-xs"
            >
              <div class="min-w-0">
                <p class="truncate font-semibold text-zinc-200">{{ item.email }}</p>
                <p v-if="item.note" class="truncate text-[10px] text-zinc-500">{{ item.note }}</p>
              </div>
              <button
                @click="auth.revokeInvitedEmail(item.email)"
                class="rounded p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                title="Quitar de lista permitida"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <!-- Rechazados / Revocados -->
        <div v-if="auth.rejectedUsers.length" class="space-y-2 pt-2 border-t border-zinc-800">
          <p class="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Revocados / Rechazados ({{ auth.rejectedUsers.length }})
          </p>
          <div
            v-for="u in auth.rejectedUsers"
            :key="u.uid"
            class="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-900/30 px-3 py-2 text-xs"
          >
            <span class="truncate text-zinc-400">{{ u.email }}</span>
            <button
              @click="handleApprove(u)"
              class="rounded bg-zinc-800 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-zinc-700 cursor-pointer"
            >
              Re-aprobar
            </button>
          </div>
        </div>
      </div>

      <!-- TAB FEEDBACK DE JUGADORES -->
      <div v-if="activeTab === 'feedback'" class="space-y-3">
        <div class="flex items-center justify-between">
          <p class="text-xs font-bold uppercase tracking-wider text-cyan-400">
            Buzón de Feedback ({{ auth.feedbackList.length }})
          </p>
          <span class="text-[11px] text-zinc-400">{{ auth.openFeedbackCount }} sin revisar</span>
        </div>

        <div v-if="!auth.feedbackList.length" class="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          Todavía no hay comentarios de jugadores. Cuando alguien envíe una sugerencia o reporte un juego, aparecerá aquí.
        </div>

        <div v-else class="space-y-2.5">
          <div
            v-for="fb in auth.feedbackList"
            :key="fb.id"
            :class="[
              'rounded-xl border p-3.5 space-y-2',
              fb.status === 'resolved' ? 'border-zinc-800/70 bg-zinc-900/30 opacity-70' : 'border-cyan-500/30 bg-zinc-900/80',
            ]"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                    {{
                      fb.category === 'bug'
                        ? 'Error'
                        : fb.category === 'performance'
                          ? 'Rendimiento'
                          : fb.category === 'request'
                            ? 'Pedido'
                            : 'Sugerencia'
                    }}
                  </span>
                  <span class="text-xs font-bold text-white">{{ fb.displayName }}</span>
                  <span v-if="fb.gameTitle" class="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-amber-300">
                    {{ fb.gameTitle }}
                  </span>
                </div>
                <p class="text-[10px] text-zinc-500 mt-0.5">
                  {{ fb.browser || 'Web' }} · {{ fb.deviceLabel || 'Dispositivo' }} {{ fb.isStandalone ? '· App PWA' : '· Pestaña' }}
                </p>
              </div>

              <div class="flex items-center gap-1 shrink-0">
                <button
                  @click="auth.setFeedbackStatus(fb.id, fb.status === 'resolved' ? 'open' : 'resolved')"
                  :class="[
                    'rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer',
                    fb.status === 'resolved'
                      ? 'bg-zinc-800 text-zinc-300'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30',
                  ]"
                >
                  {{ fb.status === 'resolved' ? 'Reabrir' : 'Revisado ✓' }}
                </button>
                <button
                  @click="auth.removeFeedback(fb.id)"
                  class="rounded-lg bg-zinc-800 p-1 text-zinc-400 hover:text-red-400 cursor-pointer"
                  title="Eliminar comentario"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p class="text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">{{ fb.message }}</p>
          </div>
        </div>
      </div>

      <!-- TAB 2: MULTI-CLOUDFLARE R2 Y JSONS -->
      <div v-if="activeTab === 'sources'" class="space-y-4">
        <form @submit.prevent="handleAddSource" class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
          <p class="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <Plus class="h-4 w-4" /> Añadir Cloudflare Worker o Catálogo JSON
          </p>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              v-model="newSource.name"
              type="text"
              placeholder="Nombre (ej: Bóveda Arcade o Bóveda PS1)"
              class="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
            <div class="grid grid-cols-2 gap-2">
              <select
                v-model="newSource.type"
                class="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="worker">Cloudflare Worker</option>
                <option value="json">Catálogo JSON</option>
              </select>
              <input
                v-model="newSource.tag"
                type="text"
                placeholder="Etiqueta (ej: 16-bit)"
                class="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div class="flex gap-2">
            <input
              v-model="newSource.url"
              type="url"
              required
              placeholder="https://tu-worker.workers.dev o https://.../catalog.json"
              class="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              :disabled="addingSource"
              class="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-black text-zinc-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
            >
              {{ addingSource ? '...' : 'Añadir' }}
            </button>
          </div>

          <label class="flex items-center justify-between text-[11px] text-zinc-400 pt-1 cursor-pointer">
            <span>Publicar en Firebase (se carga automáticamente a todos los jugadores aprobados)</span>
            <input v-model="newSource.saveGlobally" type="checkbox" class="accent-cyan-400 ml-2" />
          </label>
        </form>

        <div class="space-y-2">
          <p class="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Bóvedas activas en el Hub ({{ library.allSources.length }})
          </p>

          <div v-if="!library.allSources.length" class="rounded-xl border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-500">
            Pega arriba tu primer Cloudflare Worker y se guardará en Firebase para cargar automáticamente apenas inicies sesión.
          </div>

          <div
            v-for="src in library.allSources"
            :key="src.url"
            class="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <Server v-if="src.type !== 'json'" class="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <FileJson v-else class="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span class="truncate text-xs font-bold text-white">{{ src.name }}</span>
                <span v-if="src.tag" class="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">{{ src.tag }}</span>
                <span
                  :class="[
                    'rounded px-1.5 py-0.5 text-[9px] font-bold uppercase',
                    src.originLayer === 'firebase'
                      ? 'bg-fuchsia-500/20 text-fuchsia-300'
                      : src.originLayer === 'factory'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-zinc-800 text-zinc-400',
                  ]"
                >
                  {{ src.originLayer === 'firebase' ? 'Firebase' : src.originLayer === 'factory' ? 'Fábrica' : 'Local' }}
                </span>
              </div>
              <p class="truncate text-[11px] font-mono text-zinc-500 mt-0.5">{{ src.url }}</p>
            </div>

            <div class="flex items-center gap-1.5 shrink-0">
              <button
                @click="copySourceUrl(src.url)"
                class="rounded-lg bg-zinc-800 p-1.5 text-cyan-300 hover:bg-zinc-700 cursor-pointer"
                title="Copiar URL"
              >
                <Check v-if="copiedText === src.url" class="h-3.5 w-3.5 text-emerald-400" />
                <Copy v-else class="h-3.5 w-3.5" />
              </button>

              <button
                v-if="src.originLayer !== 'factory'"
                @click="library.toggleSourceEnabled(src)"
                class="rounded-lg bg-zinc-800 p-1.5 text-zinc-300 hover:text-white cursor-pointer"
                :title="src.enabled === false ? 'Activar bóveda' : 'Pausar bóveda'"
              >
                <Eye v-if="src.enabled !== false" class="h-3.5 w-3.5 text-emerald-400" />
                <EyeOff v-else class="h-3.5 w-3.5 text-zinc-500" />
              </button>

              <button
                v-if="src.originLayer !== 'factory'"
                @click="library.removeSource(src)"
                class="rounded-lg bg-zinc-800 p-1.5 text-zinc-400 hover:text-red-400 cursor-pointer"
                title="Eliminar fuente"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <!-- FEATURE FLAGS (CONTROL DE MÓDULOS VISIBLES PARA JUGADORES) -->
        <div class="rounded-xl border border-cyan-500/35 bg-cyan-500/5 p-4 space-y-3">
          <div>
            <p class="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <Sliders class="h-4 w-4" /> Funciones Visibles (Modo Rendimiento)
            </p>
            <p class="text-[11px] text-zinc-400 mt-0.5">
              Oculta módulos pesados mientras pules el catálogo 1P. Cuando están apagados no consumen RAM ni Firebase.
            </p>
          </div>

          <div class="space-y-2">
            <div class="rounded-lg border border-zinc-800 bg-zinc-950/80 p-2.5 space-y-1.5">
              <span class="block text-[11px] font-semibold text-zinc-300">Salas Multijugador 2P</span>
              <div class="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  @click="handleUpdateFeatureFlags({ mpVisibility: 'off' })"
                  :class="['rounded-lg py-1.5 text-[11px] font-bold cursor-pointer transition', lobby.multiplayerVisibility === 'off' ? 'bg-zinc-200 text-zinc-950' : 'bg-zinc-900 text-zinc-400 hover:text-white']"
                >
                  Oculto
                </button>
                <button
                  type="button"
                  @click="handleUpdateFeatureFlags({ mpVisibility: 'admin' })"
                  :class="['rounded-lg py-1.5 text-[11px] font-bold cursor-pointer transition', lobby.multiplayerVisibility === 'admin' ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400 hover:text-white']"
                >
                  Solo Admin (Lab)
                </button>
                <button
                  type="button"
                  @click="handleUpdateFeatureFlags({ mpVisibility: 'all' })"
                  :class="['rounded-lg py-1.5 text-[11px] font-bold cursor-pointer transition', lobby.multiplayerVisibility === 'all' ? 'bg-emerald-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400 hover:text-white']"
                >
                  Todos
                </button>
              </div>
            </div>

            <label class="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-[11px] text-zinc-200 cursor-pointer">
              <span>Activar Streaming "En Vivo" (desactivado ahorra mucha batería/CPU)</span>
              <input
                type="checkbox"
                :checked="lobby.streamingEnabled"
                @change="handleUpdateFeatureFlags({ streaming: $event.target.checked })"
                class="accent-rose-500"
              />
            </label>
          </div>
        </div>

        <!-- MOTOR MULTIJUGADOR 2P HÍBRIDO (CONTROL EXCLUSIVO ADMIN) -->
        <div class="rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/5 p-4 space-y-3.5">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-fuchsia-300 flex items-center gap-1.5">
                <Globe class="h-4 w-4" /> Motor Multijugador 2P (Control Admin)
              </p>
              <p class="text-[11px] text-zinc-400 mt-0.5">
                Elige cómo funcionan las Salas 2P para toda la plataforma. Los jugadores no ven menús técnicos.
              </p>
            </div>
            <span
              :class="[
                'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase',
                lobby.effectiveMultiplayerMode === 'netplay'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40',
              ]"
            >
              Activo: {{ lobby.effectiveMultiplayerMode === 'netplay' ? 'Render Netplay' : '2P Directo' }}
            </span>
          </div>

          <!-- Selector de 2 tarjetas exclusivo Admin -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              :disabled="savingNetplay"
              @click="handleSelectMultiplayerMode('netplay')"
              :class="[
                'rounded-xl border p-3 text-left transition cursor-pointer',
                selectedMpMode === 'netplay'
                  ? 'border-fuchsia-400 bg-fuchsia-500/15 shadow-lg shadow-fuchsia-500/10'
                  : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700',
              ]"
            >
              <div class="flex items-center justify-between gap-1">
                <span class="text-xs font-black text-white flex items-center gap-1.5">
                  <Globe class="h-3.5 w-3.5 text-fuchsia-400" /> Render Netplay
                </span>
                <span class="rounded bg-emerald-500/20 px-1.5 py-0.2 text-[9px] font-bold text-emerald-300">
                  Recomendado
                </span>
              </div>
              <p class="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                60 FPS nativos, audio en ambos celulares, mínimos datos y no calienta el teléfono del Host.
              </p>
            </button>

            <button
              type="button"
              :disabled="savingNetplay"
              @click="handleSelectMultiplayerMode('direct')"
              :class="[
                'rounded-xl border p-3 text-left transition cursor-pointer',
                selectedMpMode === 'direct'
                  ? 'border-cyan-400 bg-cyan-500/15 shadow-lg shadow-cyan-500/10'
                  : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700',
              ]"
            >
              <div class="flex items-center justify-between gap-1">
                <span class="text-xs font-black text-white flex items-center gap-1.5">
                  <Zap class="h-3.5 w-3.5 text-cyan-400" /> 2P Directo (1 Clic)
                </span>
                <span class="rounded bg-zinc-800 px-1.5 py-0.2 text-[9px] font-bold text-zinc-300">
                  Sin Render
                </span>
              </div>
              <p class="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                El Host transmite video P2P y P2 entra directo sin bajar ROM. Ideal si P2 tiene celular básico.
              </p>
            </button>
          </div>

          <!-- URL de Render + Botón Despertar -->
          <form @submit.prevent="handleSaveGlobalNetplay" class="space-y-2 pt-1 border-t border-zinc-800/80">
            <label class="block text-[11px] font-semibold text-zinc-300">
              URL de tu servidor Netplay en Render
            </label>
            <div class="flex gap-2">
              <input
                v-model="globalNetplayInput"
                type="url"
                placeholder="https://atlas-netplay.onrender.com"
                class="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-fuchsia-400 focus:outline-none"
              />
              <button
                type="submit"
                :disabled="savingNetplay"
                class="rounded-lg bg-fuchsia-600 px-4 py-2 text-xs font-bold text-white hover:bg-fuchsia-500 disabled:opacity-50 cursor-pointer"
              >
                Guardar
              </button>
            </div>

            <div
              v-if="selectedMpMode === 'netplay' && !lobby.effectiveNetplayUrl"
              class="flex items-center gap-1.5 text-[11px] text-amber-300"
            >
              <AlertTriangle class="h-3.5 w-3.5 shrink-0" />
              <span>Pega y guarda tu URL de Render arriba; mientras esté vacía se usará 2P Directo como respaldo.</span>
            </div>

            <label
              v-if="selectedMpMode === 'netplay'"
              class="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-[11px] text-zinc-200 cursor-pointer"
            >
              <span>Auto-conectar Netplay (P1 crea sala y P2 se une solos)</span>
              <input
                type="checkbox"
                :checked="selectedAutoNetplay"
                @change="handleToggleAutoNetplay($event.target.checked)"
                class="accent-fuchsia-400"
              />
            </label>

            <div
              v-if="lobby.effectiveNetplayUrl"
              class="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 py-1.5 text-[11px]"
            >
              <span class="flex items-center gap-1.5 text-zinc-300">
                <Loader2 v-if="lobby.netplayWakeState === 'waking'" class="h-3.5 w-3.5 text-amber-400 animate-spin" />
                <CheckCircle2 v-else-if="lobby.netplayWakeState === 'ready'" class="h-3.5 w-3.5 text-emerald-400" />
                <AlertTriangle v-else-if="lobby.netplayWakeState === 'error'" class="h-3.5 w-3.5 text-red-400 shrink-0" />
                <Globe v-else class="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                {{
                  lobby.netplayWakeDetail ||
                  (lobby.netplayWakeState === 'waking'
                    ? 'Verificando Render...'
                    : lobby.netplayWakeState === 'ready'
                      ? 'Servidor Netplay operativo'
                      : 'Sin verificar aún')
                }}
              </span>
              <button
                type="button"
                @click="lobby.wakeNetplayServer(true)"
                class="flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-bold text-cyan-300 hover:bg-zinc-700 cursor-pointer shrink-0"
              >
                <RefreshCw :class="['h-3 w-3', lobby.netplayWakeState === 'waking' ? 'animate-spin' : '']" />
                Probar / Despertar
              </button>
            </div>

            <p v-if="errorMsg" class="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-[11px] text-red-300">
              {{ errorMsg }}
            </p>
            <p v-if="statusMsg" class="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2 text-[11px] text-emerald-300">
              {{ statusMsg }}
            </p>
          </form>
        </div>

      </div>

      <!-- TAB 3: CLAVE R2 -->
      <div v-if="activeTab === 'keys'" class="space-y-4">
        <p class="text-xs text-zinc-400 leading-relaxed">
          Desbloquea la escritura directa en tus buckets de Cloudflare R2 para subir carátulas WebP y fijar núcleos, botones de carcasa y VSync globalmente.
        </p>

        <form @submit.prevent="handleUnlockKey" class="space-y-3">
          <div>
            <label class="block text-xs text-zinc-400 mb-1">Worker destino</label>
            <select
              v-model="selectedWorkerForKey"
              class="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white"
            >
              <option value="">Todos los Cloudflare Workers conectados ({{ library.workerSources.length }})</option>
              <option v-for="w in library.workerSources" :key="w.url" :value="w.url">
                {{ w.name }} — {{ w.url }}
              </option>
            </select>
          </div>

          <div class="relative">
            <Lock class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              v-model="keyInput"
              type="password"
              placeholder="Ingresa tu ADMIN_KEY de Cloudflare..."
              required
              class="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            :disabled="checking"
            class="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-black text-zinc-950 hover:bg-amber-300 disabled:opacity-50 transition cursor-pointer"
          >
            {{ checking ? 'Verificando con Cloudflare...' : 'Desbloquear Edición en R2' }}
          </button>
        </form>

        <button
          v-if="library.workerAdminUnlocked"
          @click="library.lockWorkerAdmin(); statusMsg = 'Claves R2 bloqueadas para esta sesión.'"
          class="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 cursor-pointer"
        >
          <LogOut class="h-4 w-4" /> Bloquear claves R2 de esta sesión
        </button>
      </div>

      <!-- TAB SUBIR ROM DIRECTA A CLOUDFLARE R2 -->
      <div v-if="activeTab === 'upload'" class="space-y-4">
        <div
          v-if="!library.workerAdminUnlocked"
          class="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
        >
          <AlertTriangle class="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>Primero desbloquea tu <strong>ADMIN_KEY</strong> en la pestaña <strong>Clave R2</strong> para poder subir archivos al bucket.</span>
        </div>

        <form @submit.prevent="handleUploadRom" class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3.5">
          <p class="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <UploadCloud class="h-4 w-4" /> Subir ROM o BIOS a Cloudflare R2
          </p>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] text-zinc-400 mb-1">Worker R2 destino</label>
              <select
                v-model="uploadForm.workerUrl"
                class="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              >
                <option v-for="w in library.workerSources" :key="w.url" :value="w.url">
                  {{ w.name }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-[11px] text-zinc-400 mb-1">Carpeta / Consola en R2</label>
              <select
                v-model="uploadForm.system"
                class="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
              >
                <option v-for="(meta, key) in SYSTEMS" :key="key" :value="key">{{ meta.label }} ({{ key }}/)</option>
                <option value="bios">Archivo BIOS (bios/)</option>
              </select>
            </div>
          </div>

          <label class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-950/60 p-5 text-center hover:border-cyan-400 transition">
            <UploadCloud class="h-7 w-7 text-cyan-400 mb-1.5" />
            <span class="text-xs font-bold text-white">
              {{ selectedRomFile ? `${selectedRomFile.name} (${formatBytes(selectedRomFile.size)})` : 'Toca para elegir archivo ROM o BIOS (máx. 95 MB)' }}
            </span>
            <span class="mt-0.5 text-[11px] text-zinc-500">Se sube directo a tu bucket R2 sin pasar por GitHub</span>
            <input type="file" class="hidden" @change="handleSelectRomToUpload" />
          </label>

          <p v-if="romWarning" class="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
            <AlertTriangle class="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{{ romWarning }}</span>
          </p>

          <div v-if="uploadForm.system !== 'bios'" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
            <input
              v-model="uploadForm.title"
              type="text"
              placeholder="Título visible (opcional)"
              class="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
            <div class="flex items-center justify-between gap-2">
              <label class="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 cursor-pointer">
                <ImagePlus class="h-3.5 w-3.5" />
                {{ selectedCoverPreview ? 'Carátula lista ✓' : 'Carátula opcional' }}
                <input type="file" accept="image/*" class="hidden" @change="handleSelectUploadCover" />
              </label>

              <label class="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                <input v-model="uploadForm.hidden" type="checkbox" class="accent-amber-400" />
                Borrador
              </label>
            </div>
          </div>

          <!-- Barra de progreso de subida -->
          <div v-if="uploadingRom" class="space-y-1.5">
            <div class="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                class="h-full bg-gradient-to-r from-cyan-400 to-fuchsia-500 transition-all duration-200"
                :style="{ width: `${uploadProgress}%` }"
              ></div>
            </div>
            <p class="text-right font-mono text-[11px] text-cyan-300">Subiendo a Cloudflare R2... {{ uploadProgress }}%</p>
          </div>

          <button
            type="submit"
            :disabled="uploadingRom || !selectedRomFile || !library.workerAdminUnlocked"
            class="w-full rounded-xl bg-cyan-500 py-2.5 text-sm font-black text-zinc-950 hover:bg-cyan-400 disabled:opacity-40 transition cursor-pointer"
          >
            {{ uploadingRom ? `Subiendo (${uploadProgress}%)...` : 'Subir a Cloudflare R2 ahora' }}
          </button>
        </form>
      </div>

      <p v-if="errorMsg" class="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
        {{ errorMsg }}
      </p>
      <p v-if="statusMsg" class="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
        {{ statusMsg }}
      </p>
    </div>
  </div>
</template>
