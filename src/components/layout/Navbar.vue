<script setup>
import { Search, Upload, Users, Tv, ShieldCheck, WifiOff, Cpu, LogIn, Layers, Trophy, Radio } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'
import { useLobbyStore } from '../../stores/lobbyStore'
import { useStreamStore } from '../../stores/streamStore'
import { SYSTEMS } from '../../services/coreMapper'

defineProps({
  crtMode: { type: Boolean, default: false },
})

const emit = defineEmits(['open-import', 'toggle-lobby', 'toggle-crt', 'open-admin', 'open-auth', 'open-multiplayer', 'open-ranking'])

const library = useLibraryStore()
const auth = useAuthStore()
const lobby = useLobbyStore()
const streamStore = useStreamStore()
</script>

<template>
  <nav class="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-xl">
    <div
      v-if="!library.isOnline"
      class="flex items-center justify-center gap-2 bg-amber-500/15 border-b border-amber-500/30 px-4 py-1.5 text-xs font-semibold text-amber-200"
    >
      <WifiOff class="h-3.5 w-3.5 text-amber-400" />
      Modo Offline activo — Juegos disponibles: {{ library.offlineList.length }}/{{ library.maxOfflineGames }}
    </div>

    <div class="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3">
      <!-- Marca AtlasProyect + Insignia de Rol visible -->
      <div class="flex items-center gap-2.5 shrink-0">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-fuchsia-600 shadow-lg shadow-orange-500/20 font-black text-zinc-950 text-base">
          A
        </div>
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
            {{ auth.isAdmin ? 'PANEL DE CONTROL ACTIVO' : auth.canAccessCloudCatalog ? 'CLOUD ARCADE CABINET' : 'ACCESO PRIVADO' }}
          </span>
        </div>
      </div>

      <!-- Buscador (solo visible si tiene acceso al catálogo o cargó ROMs locales) -->
      <div v-if="auth.canAccessCloudCatalog || library.games.length" class="relative flex-1 max-w-md hidden sm:block">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          v-model="library.searchQuery"
          type="text"
          placeholder="Buscar juego, consola o bóveda..."
          class="w-full rounded-full border border-zinc-800 bg-zinc-900/90 py-1.5 pl-9 pr-4 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <!-- Acciones -->
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          v-if="auth.canAccessCloudCatalog"
          @click="emit('toggle-crt')"
          :class="[
            'hidden lg:flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer',
            crtMode
              ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
              : 'border-zinc-800 text-zinc-400 hover:text-white',
          ]"
          title="Efecto CRT global"
        >
          <Tv class="h-4 w-4" /> CRT
        </button>

        <!-- Salas 2P Online -->
        <button
          v-if="auth.canAccessCloudCatalog"
          @click="emit('open-multiplayer')"
          class="relative flex items-center gap-1 rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 px-2.5 py-1.5 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/25 transition cursor-pointer"
          title="Salas Multijugador 2P"
        >
          <Radio class="h-4 w-4 text-fuchsia-400" />
          <span class="hidden md:inline">2P / Vivo</span>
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
          title="Ranking y Estadísticas del Salón"
        >
          <Trophy class="h-4 w-4" />
          <span class="hidden lg:inline">Ranking</span>
        </button>

        <!-- Cargar ROM propia -->
        <button
          @click="emit('open-import')"
          class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-950 hover:bg-cyan-400 transition cursor-pointer"
          title="Cargar tus propias ROMs desde tu dispositivo"
        >
          <Upload class="h-4 w-4" />
          <span class="hidden sm:inline">ROM</span>
        </button>

        <!-- Botón Panel Admin: VISIBLE EXCLUSIVAMENTE PARA EL ADMINISTRADOR LOGUEADO -->
        <button
          v-if="auth.isAdmin"
          @click="emit('open-admin')"
          class="relative flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/20 px-2.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30 transition cursor-pointer"
          title="Panel Administrador: Usuarios, Cloudflare R2 y Claves"
        >
          <ShieldCheck class="h-4 w-4" />
          <span class="hidden md:inline">Admin</span>
          <span
            v-if="auth.pendingRequests.length"
            class="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-black text-white shadow"
          >
            {{ auth.pendingRequests.length }}
          </span>
        </button>

        <!-- Cuenta Firebase / Perfil (espera a auth.initialized para no parpadear "Entrar" al recargar) -->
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

    <!-- Buscador móvil + Filtros (solo cuando tiene acceso al catálogo o ROMs cargadas) -->
    <div v-if="auth.canAccessCloudCatalog || library.games.length" class="mx-auto max-w-7xl px-4 pb-2.5 space-y-2">
      <div class="relative sm:hidden">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          v-model="library.searchQuery"
          type="text"
          placeholder="Buscar juego, consola..."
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
            <option value="all" class="bg-zinc-950">Todas las bóvedas</option>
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
