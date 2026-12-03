<script setup>
import { ref, reactive } from 'vue'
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
} from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'

const emit = defineEmits(['close'])
const library = useLibraryStore()
const auth = useAuthStore()

const activeTab = ref('users') // 'users' | 'sources' | 'keys' | 'stats'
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
            Control de acceso por correo, múltiples Workers R2 / JSON y edición global.
          </p>
        </div>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Pestañas -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl bg-zinc-900 p-1 text-xs">
        <button
          @click="activeTab = 'users'"
          :class="['relative rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'users' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          <Users class="h-3.5 w-3.5" /> Usuarios
          <span
            v-if="auth.pendingRequests.length"
            class="rounded-full bg-red-500 px-1.5 py-0.2 text-[10px] font-black text-white"
          >
            {{ auth.pendingRequests.length }}
          </span>
        </button>
        <button
          @click="activeTab = 'sources'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer', activeTab === 'sources' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Fuentes R2 ({{ library.allSources.length }})
        </button>
        <button
          @click="activeTab = 'keys'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer', activeTab === 'keys' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Clave R2 ({{ library.workerAdminUnlocked ? 'ON' : 'OFF' }})
        </button>
        <button
          @click="activeTab = 'stats'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer', activeTab === 'stats' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Resumen
        </button>
      </div>

      <!-- TAB 1: USUARIOS, SOLICITUDES Y CORREOS PERMITIDOS -->
      <div v-if="activeTab === 'users'" class="space-y-5">
        <!-- Pre-autorizar / Invitar correo -->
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
              <p class="text-xs font-bold text-white truncate">{{ u.displayName }}</p>
              <p class="text-[11px] text-zinc-400 truncate">{{ u.email }}</p>
            </div>
            <button
              @click="handleReject(u)"
              class="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-red-500/40 hover:text-red-300 cursor-pointer"
            >
              Revocar
            </button>
          </div>
        </div>

        <!-- Correos Pre-autorizados (Whitelist) -->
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
      </div>

      <!-- TAB 3: CLAVE ADMIN_KEY PARA EDITAR FICHAS Y SUBIR COVERS A R2 -->
      <div v-if="activeTab === 'keys'" class="space-y-4">
        <p class="text-xs text-zinc-400 leading-relaxed">
          Desbloquea la escritura directa en tus buckets de Cloudflare R2 para subir carátulas WebP y fijar núcleos/VSync globalmente.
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

      <!-- TAB 4: RESUMEN -->
      <div v-if="activeTab === 'stats'" class="space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-amber-300">{{ auth.pendingRequests.length }}</p>
            <p class="text-[11px] text-zinc-400">Pendientes</p>
          </div>
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-emerald-400">{{ auth.approvedPlayers.length }}</p>
            <p class="text-[11px] text-zinc-400">Jugadores</p>
          </div>
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-cyan-300">{{ library.enabledSources.length }}</p>
            <p class="text-[11px] text-zinc-400">Bóvedas R2</p>
          </div>
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-white">{{ library.games.filter(g => !g.hidden).length }}</p>
            <p class="text-[11px] text-zinc-400">Publicados</p>
          </div>
        </div>

        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-xs text-zinc-300 space-y-1.5">
          <p class="font-bold text-white flex items-center gap-1.5">
            <Cloud class="h-4 w-4 text-fuchsia-400" /> Sesión Administrativa
          </p>
          <p>Administrador activo: <strong class="text-amber-300">{{ auth.email }}</strong></p>
          <p>Escritura en R2 (ADMIN_KEY): <strong :class="library.workerAdminUnlocked ? 'text-emerald-400' : 'text-zinc-400'">{{ library.workerAdminUnlocked ? 'Desbloqueada' : 'Pendiente (ir a Clave R2)' }}</strong></p>
        </div>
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
