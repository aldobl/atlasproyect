<script setup>
import { Play, PlusCircle, Sparkles, Info, Heart } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { SYSTEMS } from '../../services/coreMapper'

defineProps({
  game: { type: Object, default: null },
})

const emit = defineEmits(['play', 'detail', 'open-import'])
const library = useLibraryStore()
</script>

<template>
  <section class="relative overflow-hidden rounded-3xl border border-zinc-800/90 bg-gradient-to-br from-zinc-900 via-zinc-950 to-indigo-950/40 p-6 sm:p-10 min-h-[260px] flex items-center">
    <div
      v-if="game?.cover"
      class="pointer-events-none absolute inset-0 opacity-30 bg-cover bg-center blur-sm scale-105 transition-all duration-700"
      :style="{ backgroundImage: `url(${game.cover})` }"
    ></div>
    <div class="pointer-events-none absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/85 to-zinc-950/30"></div>
    <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent"></div>

    <div v-if="game" class="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 w-full">
      <div class="max-w-2xl space-y-4">
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/15 border border-cyan-500/30 px-3 py-1 text-xs font-bold text-cyan-300 uppercase tracking-wider">
            <Sparkles class="h-3.5 w-3.5" /> Destacado
          </span>
          <span class="rounded-full bg-zinc-900/90 border border-zinc-700 px-2.5 py-1 text-[11px] font-semibold text-zinc-300">
            {{ SYSTEMS[game.system]?.label || game.system }}
          </span>
          <span v-if="game.year" class="text-xs font-mono text-zinc-400">{{ game.year }}</span>
        </div>

        <h1 class="text-3xl sm:text-5xl font-black tracking-tight text-white drop-shadow">
          {{ game.title }}
        </h1>

        <p class="text-sm sm:text-base text-zinc-300 line-clamp-2 max-w-xl">
          {{ game.description || 'Presiona jugar para iniciar la máquina directamente en tu navegador con soporte táctil y gamepad.' }}
        </p>

        <div class="flex flex-wrap items-center gap-3 pt-2">
          <button
            @click="emit('play', game)"
            class="flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-black text-zinc-950 hover:bg-cyan-300 transition shadow-lg cursor-pointer"
          >
            <Play class="h-5 w-5 fill-current" /> JUGAR AHORA
          </button>

          <button
            @click="emit('detail', game)"
            class="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/80 px-4 py-3 text-sm font-semibold text-white hover:bg-zinc-800 transition cursor-pointer"
          >
            <Info class="h-4 w-4 text-cyan-400" /> Ficha y Carátula
          </button>

          <button
            @click="library.toggleFavorite(game.id)"
            :class="[
              'rounded-xl border p-3 transition cursor-pointer',
              library.isFavorite(game.id)
                ? 'border-fuchsia-500/50 bg-fuchsia-500/20 text-fuchsia-300'
                : 'border-zinc-700 bg-zinc-900/80 text-zinc-300 hover:text-white',
            ]"
            title="Agregar o quitar de Mi Lista"
          >
            <Heart :class="['h-5 w-5', library.isFavorite(game.id) ? 'fill-current' : '']" />
          </button>
        </div>
      </div>

      <img
        v-if="game.cover"
        :src="game.cover"
        :alt="game.title"
        class="hidden lg:block h-52 w-38 rounded-2xl object-cover border border-zinc-700/70 shadow-2xl shadow-black/80 shrink-0"
      />
    </div>

    <div v-else class="relative z-10 max-w-2xl space-y-4">
      <span class="inline-block rounded-full bg-fuchsia-500/15 border border-fuchsia-500/30 px-3 py-1 text-xs font-bold text-fuchsia-300 uppercase tracking-widest">
        Insert Coin
      </span>
      <h1 class="text-3xl sm:text-5xl font-black tracking-tight text-white">
        Tu Salón Arcade en la Nube
      </h1>
      <p class="text-sm sm:text-base text-zinc-400">
        Conecta tu bucket de <span class="text-cyan-300 font-semibold">Cloudflare R2</span> o carga tus propias ROMs para jugar desde cualquier dispositivo.
      </p>
      <div class="pt-2">
        <button
          @click="emit('open-import')"
          class="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-6 py-3 text-sm font-black text-zinc-950 hover:opacity-90 transition shadow-lg shadow-cyan-500/20 cursor-pointer"
        >
          <PlusCircle class="h-5 w-5" /> Conectar Cloudflare R2 o Cargar ROM
        </button>
      </div>
    </div>
  </section>
</template>
