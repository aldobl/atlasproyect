<script setup>
import {
  Search,
  Upload,
  Users,
  ShieldCheck,
  WifiOff,
  Cpu,
  LogIn,
  Layers,
  Trophy,
  Radio,
  Download,
  MessageSquarePlus,
} from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'
import { useLobbyStore } from '../../stores/lobbyStore'
import { useStreamStore } from '../../stores/streamStore'
import { usePwaStore } from '../../stores/pwaStore'
import { SYSTEMS } from '../../services/coreMapper'
import BrandLogo from './BrandLogo.vue'

defineProps({
  crtMode: { type: Boolean, default: false },
})

const emit = defineEmits([
  'open-import',
  'toggle-lobby',
  'toggle-crt',
  'open-admin',
  'open-auth',
  'open-multiplayer',
  'open-ranking',
  'open-feedback',
])

const library = useLibraryStore()
const auth = useAuthStore()
const lobby = useLobbyStore()
const streamStore = useStreamStore()
const pwa = usePwaStore()
</script>

<template>
  <nav class="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/95">
    <div
      v-if="!library.isOnline"
      class="flex items-center justify-center gap-2 bg-amber-500/15 border-b border-amber-500/30 px-4 py-1.5 text-xs font-semibold text-amber-200"
    >
      <WifiOff class="h-3.5 w-3.5 text-amber-400" />
      Modo Offline activo — Juegos guardados: {{ library.offlineList.length }}/{{ library.maxOfflineGames }}
    </div>

    <div class="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3">
      <!-- Marca AtlasProyect con Logo -->
      <div class="flex items-center gap-2.5 shrink-0">
        <BrandLogo size-class="h-9 w-9" rounded-class="rounded-xl" />
        <div class="leading-tight">
          <div class="flex items-center gap-1.5">
            <span class="text-sm sm:text-base font-black tracking-wider uppercase text-white">
              ATLAS<span class="text-cyan-400">PROYECT</span>
            </span>
            <span
              :class="['rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider', auth.roleBadge.classes]"
            >
              {{ auth.roleBadge.label }}
            </span>
          </div>
          <span class="hidden sm:block text-[10px] font-mono text-zinc-500">
            {{ auth.isAdmin ? 'PANEL DE CONTROL' : auth.canAccessCloudCatalog ? 'SALÓN ARCADE' : 'ACCESO PRIVADO' }}
          </span>
        </div>
      </div>

      <!-- Buscador -->
      <div v-if="auth.canAccessCloudCatalog || library.games.length" class="relative flex-1 max-w-md hidden sm:block">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          v-model="library.searchQuery"
          type="text"
          placeholder="Buscar juego o consola..."
          class="w-full rounded-full border border-zinc-800 bg-zinc-900/90 py-1.5 pl-9 pr-4 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <!-- Acciones -->
      <div class="flex items-center gap-1.5 shrink-0">
        <!-- Botón Instalar App (PWA) cuando el navegador lo permite -->
        <button
          v-if="pwa.canPromptInstall"
          @click="pwa.installApp()"
          class="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
          title="Instalar AtlasProyect como App en tu dispositivo"
        >
          <Download class="h-3.5 w-3.5" />
          <span class="hidden md:inline">Instalar</span>
        </button>

        <!-- Salas 2P / En Vivo: solo visible si Admin habilitó el Feature Flag -->
        <button
          v-if="lobby.canSeeMultiplayer || lobby.canUseStreaming"
          @click="emit('open-multiplayer')"
          class="relative flex items-center gap-1 rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 px-2.5 py-1.5 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/25 transition cursor-pointer"
          :title="lobby.multiplayerVisibility === 'admin' ? 'Laboratorio 2P (solo visible para Admin)' : 'Salas 2P'"
        >
          <Radio class="h-4 w-4 text-fuchsia-400" />
          <span class="hidden md:inline">{{ lobby.multiplayerVisibility === 'admin' ? 'Lab 2P' : '2P' }}</span>
          <span
            v-if="lobby.rooms.length + streamStore.liveStreams.length"
            :class="[
              'absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-black',
              streamStore.liveStreams.length ? 'bg-rose-500 text-white' : 'bg-emerald-400 text-zinc-950',
            ]"
          >
            {{ lobby.rooms.length + streamStore.liveStreams.length }}
          </span>
        </button>

        <!-- Ranking del Salón -->
        <button
          v-if="auth.canAccessCloudCatalog"
          @click="emit('open-ranking')"
          class="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:border-amber-400/50 transition cursor-pointer"
          title="Ranking del Salón"
        >
          <Trophy class="h-4 w-4" />
          <span class="hidden lg:inline">Ranking</span>
        </button>

        <!-- Buzón de Feedback -->
        <button
          v-if="auth.canAccessCloudCatalog"
          @click="emit('open-feedback')"
          class="hidden sm:flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-bold text-zinc-300 hover:border-cyan-400/50 hover:text-cyan-300 transition cursor-pointer"
          title="Enviar sugerencia o reportar un juego"
        >
          <MessageSquarePlus class="h-4 w-4" />
          <span class="hidden xl:inline">Feedback</span>
        </button>

        <!-- Cargar ROM propia -->
        <button
          @click="emit('open-import')"
          class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-950 hover:bg-cyan-400 transition cursor-pointer"
          title="Cargar tu propia ROM desde el dispositivo"
        >
          <Upload class="h-4 w-4" />
          <span class="hidden sm:inline">ROM</span>
        </button>

        <!-- Botón Panel Admin: SOLO ADMIN -->
        <button
          v-if="auth.isAdmin"
          @click="emit('open-admin')"
          class="relative flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30 transition cursor-pointer"
          title="Panel Administrador"
        >
          <ShieldCheck class="h-4 w-4" />
          <span class="hidden md:inline">Admin</span>
          <span
            v-if="auth.pendingRequests.length + auth.openFeedbackCount"
            class="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-black text-white shadow"
          >
            {{ auth.pendingRequests.length + auth.openFeedbackCount }}
          </span>
        </button>

        <!-- Cuenta Firebase / Perfil -->
        <div
          v-if="!auth.initialized"
          class="h-8 w-16 rounded-lg border border-zinc-800 bg-zinc-900 animate-pulse"
        ></div>

        <button
          v-else-if="!auth.isLoggedIn"
          @click="emit('open-auth')"
          class="flex items-center gap-1.5 rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-fuchsia-200 hover:bg-fuchsia-500/25 transition cursor-pointer"
        >
          <LogIn class="h-4 w-4" />
          <span>Entrar</span>
        </button>

        <button
          v-else
          @click="emit('toggle-lobby')"
          class="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2 sm:px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:border-fuchsia-500/60 transition cursor-pointer"
        >
          <img
            v-if="auth.photoURL"
            :src="auth.photoURL"
            :alt="auth.displayName"
            class="h-6 w-6 rounded-full object-cover"
          />
          <Users v-else class="h-4 w-4 text-fuchsia-400" />
          <span class="hidden sm:inline max-w-[100px] truncate">{{ auth.displayName }}</span>
        </button>
      </div>
    </div>

    <!-- Buscador móvil + Filtros -->
    <div v-if="auth.canAccessCloudCatalog || library.games.length" class="mx-auto max-w-7xl px-4 pb-2.5 space-y-2">
      <div class="relative sm:hidden">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          v-model="library.searchQuery"
          type="text"
          placeholder="Buscar juego o consola..."
          class="w-full rounded-full border border-zinc-800 bg-zinc-900/90 py-1.5 pl-9 pr-4 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <button
          @click="library.selectedSystem = 'all'"
          :class="[
            'shrink-0 rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer',
            library.selectedSystem === 'all'
              ? 'bg-white text-zinc-950'
              : 'bg-zinc-900 text-zinc-400 hover:text-white',
          ]"
        >
          Todas
        </button>

        <button
          @click="library.onlyCompatible = !library.onlyCompatible"
          :class="[
            'shrink-0 flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer',
            library.onlyCompatible
              ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white',
          ]"
          :title="`Tu equipo: ${library.deviceProfile.label}`"
        >
          <Cpu class="h-3.5 w-3.5" /> Óptimos
        </button>

        <div v-if="library.enabledSources.length > 1" class="shrink-0 flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5">
          <Layers class="h-3.5 w-3.5 text-amber-400" />
          <select
            v-model="library.selectedSourceId"
            class="bg-transparent text-xs font-semibold text-zinc-200 focus:outline-none cursor-pointer"
          >
            <option value="all" class="bg-zinc-950">Todas las colecciones</option>
            <option
              v-for="src in library.enabledSources"
              :key="src.id"
              :value="src.id"
              class="bg-zinc-950"
            >
              {{ src.tag ? `${src.tag} · ` : '' }}{{ src.name }}
            </option>
          </select>
        </div>

        <button
          v-for="(meta, key) in SYSTEMS"
          :key="key"
          @click="library.selectedSystem = key"
          :class="[
            'shrink-0 rounded-full px-3.5 py-1 text-xs font-bold transition cursor-pointer',
            library.selectedSystem === key
              ? 'bg-cyan-400 text-zinc-950'
              : 'bg-zinc-900 text-zinc-400 hover:text-white',
          ]"
        >
          {{ meta.label }}
        </button>
      </div>
    </div>
  </nav>
</template>
