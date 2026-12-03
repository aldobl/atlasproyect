<script setup>
import { Search, Upload, Users, Tv, Shield, ShieldCheck, WifiOff, Cpu, LogIn, Layers } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'
import { SYSTEMS } from '../../services/coreMapper'

defineProps({
  crtMode: { type: Boolean, default: false },
})

const emit = defineEmits(['open-import', 'toggle-lobby', 'toggle-crt', 'open-admin', 'open-auth'])

const library = useLibraryStore()
const auth = useAuthStore()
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
      <!-- Marca AtlasProyect -->
      <div class="flex items-center gap-2.5 shrink-0">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-fuchsia-600 shadow-lg shadow-orange-500/20 font-black text-zinc-950 text-base">
          A
        </div>
        <div class="leading-tight">
          <span class="block text-sm sm:text-base font-black tracking-wider uppercase text-white">
            ATLAS<span class="text-cyan-400">PROYECT</span>
          </span>
          <span class="hidden sm:block text-[10px] font-mono text-zinc-400">
            {{ library.isAdmin ? 'MODO ADMINISTRADOR' : 'CLOUD ARCADE CABINET' }}
          </span>
        </div>
      </div>

      <!-- Buscador -->
      <div class="relative flex-1 max-w-md">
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

        <!-- Botón directo para que cualquier jugador cargue sus propias ROMs -->
        <button
          @click="emit('open-import')"
          class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-950 hover:bg-cyan-400 transition cursor-pointer"
          title="Cargar tus propias ROMs desde tu dispositivo"
        >
          <Upload class="h-4 w-4" />
          <span class="hidden sm:inline">Cargar ROM</span>
        </button>

        <!-- Panel Admin (Multi-Cloudflare + R2 Keys + JSONs) -->
        <button
          @click="emit('open-admin')"
          :class="[
            'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer',
            library.isAdmin
              ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white',
          ]"
          title="Panel Administrador y Fuentes Cloudflare"
        >
          <ShieldCheck v-if="library.isAdmin" class="h-4 w-4" />
          <Shield v-else class="h-4 w-4" />
          <span class="hidden md:inline">{{ library.isAdmin ? 'Admin' : 'Admin' }}</span>
        </button>

        <!-- Botón Cuenta Firebase / Perfil -->
        <button
          v-if="!auth.isLoggedIn"
          @click="emit('open-auth')"
          class="flex items-center gap-1.5 rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-fuchsia-200 hover:bg-fuchsia-500/25 transition cursor-pointer"
        >
          <LogIn class="h-4 w-4" />
          <span class="hidden sm:inline">Entrar</span>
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

    <!-- Barra de filtros: Consolas + Hardware + Selector Multi-Cloudflare (si hay >1 bóveda) -->
    <div class="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 pb-2.5 no-scrollbar">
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

      <!-- Filtro por bóveda/servidor cuando hay múltiples Cloudflare conectados -->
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
  </nav>
</template>
