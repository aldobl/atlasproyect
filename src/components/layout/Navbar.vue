<script setup>
import { Search, PlusCircle, Users, Tv, Shield, ShieldCheck, WifiOff, Cpu } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useLobbyStore } from '../../stores/lobbyStore'
import { SYSTEMS } from '../../services/coreMapper'

defineProps({
  crtMode: { type: Boolean, default: false },
})

const emit = defineEmits(['open-import', 'toggle-lobby', 'toggle-crt', 'open-admin'])

const library = useLibraryStore()
const lobby = useLobbyStore()
</script>

<template>
  <nav class="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-xl">
    <!-- Banner si el dispositivo está sin conexión -->
    <div
      v-if="!library.isOnline"
      class="flex items-center justify-center gap-2 bg-amber-500/15 border-b border-amber-500/30 px-4 py-1.5 text-xs font-semibold text-amber-200"
    >
      <WifiOff class="h-3.5 w-3.5 text-amber-400" />
      Modo Offline activo — Mostrando tus juegos guardados ({{ library.offlineList.length }}/{{ library.maxOfflineGames }})
    </div>

    <div class="mx-auto flex max-w-7xl items-center justify-between gap-2.5 px-4 py-3">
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
          placeholder="Buscar juego, consola..."
          class="w-full rounded-full border border-zinc-800 bg-zinc-900/90 py-1.5 pl-9 pr-4 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <!-- Acciones -->
      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          @click="emit('toggle-crt')"
          :class="[
            'hidden lg:flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer',
            crtMode
              ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
              : 'border-zinc-800 text-zinc-400 hover:text-white',
          ]"
          title="Efecto CRT en interfaz"
        >
          <Tv class="h-4 w-4" /> CRT
        </button>

        <!-- Botón Acceso Admin -->
        <button
          @click="emit('open-admin')"
          :class="[
            'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer',
            library.isAdmin
              ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white',
          ]"
          :title="library.isAdmin ? 'Panel Administrador activo' : 'Iniciar modo Administrador'"
        >
          <ShieldCheck v-if="library.isAdmin" class="h-4 w-4" />
          <Shield v-else class="h-4 w-4" />
          <span class="hidden md:inline">{{ library.isAdmin ? 'Admin ON' : 'Admin' }}</span>
        </button>

        <button
          @click="emit('open-import')"
          class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-950 hover:bg-cyan-400 transition cursor-pointer"
        >
          <PlusCircle class="h-4 w-4" />
          <span class="hidden sm:inline">Fuente / ROM</span>
        </button>

        <button
          @click="emit('toggle-lobby')"
          class="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-200 hover:border-fuchsia-500/60 transition cursor-pointer"
        >
          <Users class="h-4 w-4 text-fuchsia-400" />
          <span class="hidden sm:inline">{{ lobby.playerName }}</span>
        </button>
      </div>
    </div>

    <!-- Filtros por consola + Prefiltro de hardware -->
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
        <Cpu class="h-3.5 w-3.5" /> Óptimos para mi equipo
      </button>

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
