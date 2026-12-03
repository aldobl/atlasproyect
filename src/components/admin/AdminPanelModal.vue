<script setup>
import { ref, reactive } from 'vue'
import {
  X,
  ShieldCheck,
  Shield,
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
} from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'

const emit = defineEmits(['close'])
const library = useLibraryStore()
const auth = useAuthStore()

const activeTab = ref('sources') // 'sources' | 'keys' | 'stats'
const keyInput = ref('')
const selectedWorkerForKey = ref('')
const checking = ref(false)
const addingSource = ref(false)
const statusMsg = ref('')
const errorMsg = ref('')
const copiedUrl = ref('')

const newSource = reactive({
  name: '',
  url: '',
  type: 'worker',
  tag: '',
  saveGlobally: true,
})

async function handleUnlockKey() {
  if (!keyInput.value.trim()) return
  checking.value = true
  errorMsg.value = ''
  statusMsg.value = ''
  try {
    const count = await library.unlockWorkerAdmin(keyInput.value.trim(), selectedWorkerForKey.value)
    statusMsg.value = `Modo Admin R2 desbloqueado en ${count} Worker(s). Ya puedes editar fichas y subir carátulas.`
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
    const canSaveCloud = Boolean(newSource.saveGlobally && auth.firebaseReady && auth.isLoggedIn)
    const res = await library.addSource({
      name: newSource.name,
      url: newSource.url,
      type: newSource.type,
      tag: newSource.tag,
      saveGlobally: canSaveCloud,
    })
    statusMsg.value = `Agregada "${res.entry.name}" (${res.count} juegos)${canSaveCloud ? ' y publicada en Firebase para todos.' : ' en este navegador.'}`
    newSource.name = ''
    newSource.url = ''
    newSource.tag = ''
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    addingSource.value = false
  }
}

async function copyShareLink(url) {
  const link = library.getShareableLink(url)
  await navigator.clipboard.writeText(link)
  copiedUrl.value = url
  setTimeout(() => (copiedUrl.value = ''), 1800)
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
            <ShieldCheck v-if="library.isAdmin" class="h-5 w-5 text-amber-400" />
            <Shield v-else class="h-5 w-5 text-cyan-400" />
            Panel Administrador — AtlasProyect
          </h2>
          <p class="text-[11px] text-zinc-400">
            Administra múltiples Cloudflare Workers, catálogos JSON y claves R2.
          </p>
        </div>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Pestañas del Panel Admin -->
      <div class="grid grid-cols-3 gap-2 rounded-xl bg-zinc-900 p-1 text-xs">
        <button
          @click="activeTab = 'sources'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer', activeTab === 'sources' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Fuentes R2 / JSON ({{ library.allSources.length }})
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

      <!-- TAB 1: MULTI-CLOUDFLARE R2 Y JSONS -->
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
              placeholder="https://tu-worker-2.workers.dev o https://.../catalog.json"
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

          <label class="flex items-center justify-between text-[11px] text-zinc-400 pt-1">
            <span>
              {{
                auth.firebaseReady && auth.isLoggedIn
                  ? 'Guardar en Firebase para que aparezca de fábrica a todos los jugadores'
                  : 'Conecta Firebase e inicia sesión para sincronizar fuentes a todos los jugadores'
              }}
            </span>
            <input
              v-model="newSource.saveGlobally"
              type="checkbox"
              :disabled="!auth.firebaseReady || !auth.isLoggedIn"
              class="accent-cyan-400 ml-2"
            />
          </label>
        </form>

        <!-- Lista de fuentes activas -->
        <div class="space-y-2">
          <p class="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Servidores conectados ({{ library.allSources.length }})
          </p>

          <div v-if="!library.allSources.length" class="rounded-xl border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-500">
            Aún no hay servidores Cloudflare ni JSONs conectados. Agrega tu primer Worker arriba o configúralo de fábrica en <code class="text-zinc-300">src/config/defaultSources.js</code>.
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
                <span
                  v-if="src.tag"
                  class="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300"
                >
                  {{ src.tag }}
                </span>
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
                @click="copyShareLink(src.url)"
                class="rounded-lg bg-zinc-800 p-1.5 text-cyan-300 hover:bg-zinc-700 cursor-pointer"
                title="Copiar link directo"
              >
                <Check v-if="copiedUrl === src.url" class="h-3.5 w-3.5 text-emerald-400" />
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

      <!-- TAB 2: CLAVE ADMIN_KEY PARA EDITAR FICHAS Y SUBIR COVERS A R2 -->
      <div v-if="activeTab === 'keys'" class="space-y-4">
        <p class="text-xs text-zinc-400 leading-relaxed">
          Desbloquea la edición directa sobre tus buckets de Cloudflare R2 (subir carátulas WebP, fijar núcleos, VSync y borradores). Si usas la misma <code class="text-cyan-300">ADMIN_KEY</code> en todos tus Workers, deja seleccionado <strong>Todos los Workers</strong>.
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
          @click="library.lockWorkerAdmin(); statusMsg = 'Edición R2 bloqueada.'"
          class="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 cursor-pointer"
        >
          <LogOut class="h-4 w-4" /> Bloquear claves R2 de esta sesión
        </button>
      </div>

      <!-- TAB 3: RESUMEN -->
      <div v-if="activeTab === 'stats'" class="space-y-4">
        <div class="grid grid-cols-3 gap-2.5 text-center">
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-cyan-300">{{ library.enabledSources.length }}</p>
            <p class="text-[11px] text-zinc-400">Bóvedas activas</p>
          </div>
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-white">{{ library.games.filter(g => !g.hidden).length }}</p>
            <p class="text-[11px] text-zinc-400">Publicados</p>
          </div>
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-amber-300">{{ library.games.filter(g => g.hidden).length }}</p>
            <p class="text-[11px] text-zinc-400">Borradores</p>
          </div>
        </div>

        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-xs text-zinc-300 space-y-1.5">
          <p class="font-bold text-white flex items-center gap-1.5">
            <Cloud class="h-4 w-4 text-fuchsia-400" /> Estado de Firebase
          </p>
          <p>Firebase configurado: <strong :class="auth.firebaseReady ? 'text-emerald-400' : 'text-amber-300'">{{ auth.firebaseReady ? 'Sí' : 'Pendiente' }}</strong></p>
          <p>Sesión activa: <strong>{{ auth.isLoggedIn ? auth.email : 'Invitado' }}</strong></p>
          <p>Rol Admin Firebase: <strong :class="auth.isFirebaseAdmin ? 'text-amber-300' : 'text-zinc-400'">{{ auth.isFirebaseAdmin ? 'Autorizado' : 'No configurado para este correo' }}</strong></p>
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
