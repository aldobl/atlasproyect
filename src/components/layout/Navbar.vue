<script setup>
import { Search, PlusCircle, Users, Tv, Gamepad2 } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useLobbyStore } from '../../stores/lobbyStore'
import { SYSTEMS } from '../../services/coreMapper'

defineProps({
  crtMode: { type: Boolean, default: false },
})

const emit = defineEmits(['open-import', 'toggle-lobby', 'toggle-crt'])

const library = useLibraryStore()
const lobby = useLobbyStore()
</script>

<template>
  <nav class="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-xl">
    <div class="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
      <div class="flex items-center gap-2.5 shrink-0">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-fuchsia-600 shadow-lg shadow-cyan-500/20">
          <Gamepad2 class="h-5 w-5 text-zinc-950" />
        </div>
        <div class="leading-tight">
          <span class="block text-sm sm:text-base font-black tracking-wider uppercase text-white">
            ARCADE<span class="text-cyan-400">FLIX</span>
          </span>
          <span class="hidden sm:block text-[10px] font-mono text-zinc-400">WEB CLOUD CABINET</span>
        </div>
      </div>

      <div class="relative flex-1 max-w-md">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          v-model="library.searchQuery"
          type="text"
          placeholder="Buscar juego, consola o género..."
          class="w-full rounded-full border border-zinc-800 bg-zinc-900/90 py-1.5 pl-9 pr-4 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
        />
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button
          @click="emit('toggle-crt')"
          :class="[
            'hidden md:flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer',
            crtMode
              ? 'border-cyan-400 bg-cyan-400/15 text-cyan-300'
              : 'border-zinc-800 text-zinc-400 hover:text-white',
          ]"
          title="Efecto CRT global en la interfaz"
        >
          <Tv class="h-4 w-4" /> CRT
        </button>

        <button
          @click="emit('open-import')"
          class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs sm:text-sm font-bold text-zinc-950 hover:bg-cyan-400 transition cursor-pointer"
        >
          <PlusCircle class="h-4 w-4" />
          <span class="hidden sm:inline">Cargar ROM / R2</span>
        </button>

        <button
          @click="emit('toggle-lobby')"
          class="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs sm:text-sm font-medium text-zinc-200 hover:border-fuchsia-500/60 transition cursor-pointer"
        >
          <Users class="h-4 w-4 text-fuchsia-400" />
          <span class="hidden sm:inline">{{ lobby.playerName }}</span>
        </button>
      </div>
    </div>

    <div class="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-2.5 no-scrollbar">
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
