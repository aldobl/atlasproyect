<script setup>
import { computed } from 'vue'
import { X, Play, Heart, Pencil, Cpu, Calendar, Tag, Gamepad2, AlertTriangle } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { SYSTEMS, getCoreForGame } from '../../services/coreMapper'

const props = defineProps({
  game: { type: Object, required: true },
})
const emit = defineEmits(['close', 'play', 'edit'])

const library = useLibraryStore()
const sysMeta = computed(() => SYSTEMS[props.game.system] || SYSTEMS.arcade)
const activeCore = computed(() => getCoreForGame(props.game))
const fav = computed(() => library.isFavorite(props.game.id))
</script>

<template>
  <div
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-2xl overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl">
      <div class="relative h-56 sm:h-64 w-full overflow-hidden bg-zinc-900">
        <img
          v-if="game.cover"
          :src="game.cover"
          :alt="game.title"
          class="h-full w-full object-cover opacity-55 blur-[2px] scale-105"
        />
        <div
          v-else
          :class="['h-full w-full bg-gradient-to-br opacity-60', sysMeta.color]"
        ></div>
        <div class="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent"></div>

        <button
          @click="emit('close')"
          class="absolute top-4 right-4 rounded-full bg-zinc-950/80 p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white transition cursor-pointer"
        >
          <X class="h-5 w-5" />
        </button>

        <div class="absolute bottom-4 left-5 right-5 flex items-end gap-4">
          <div class="hidden sm:flex h-36 w-28 shrink-0 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-xl items-center justify-center">
            <img v-if="game.cover" :src="game.cover" :alt="game.title" class="h-full w-full object-cover" />
            <Gamepad2 v-else class="h-10 w-10 text-zinc-500" />
          </div>

          <div class="min-w-0 flex-1">
            <span :class="['inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider mb-1.5', sysMeta.badge]">
              {{ sysMeta.label }}
            </span>
            <h2 class="text-2xl sm:text-3xl font-black text-white truncate">{{ game.title }}</h2>
          </div>
        </div>
      </div>

      <div class="p-5 sm:p-6 space-y-5">
        <div
          v-if="game.warning"
          class="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
        >
          <AlertTriangle class="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{{ game.warning }}</span>
        </div>

        <div class="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
          <span class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1">
            <Cpu class="h-3.5 w-3.5 text-cyan-400" /> Núcleo: <strong class="text-zinc-200">{{ activeCore }}</strong>
          </span>
          <span v-if="game.fileName" class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1 font-mono text-[11px]">
            {{ game.fileName }}
          </span>
          <span v-if="game.genre" class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1">
            <Tag class="h-3.5 w-3.5 text-fuchsia-400" /> {{ game.genre }}
          </span>
          <span v-if="game.year" class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1 font-mono">
            <Calendar class="h-3.5 w-3.5 text-amber-400" /> {{ game.year }}
          </span>
        </div>

        <p class="text-sm text-zinc-300 leading-relaxed">
          {{ game.description || 'Sin descripción aún. Puedes editar la ficha para agregar carátula, sinopsis o cambiar el núcleo de emulación.' }}
        </p>

        <div class="flex flex-wrap items-center gap-3 pt-1">
          <button
            @click="emit('play', game)"
            class="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-7 py-3 text-sm font-black text-zinc-950 hover:bg-cyan-300 transition shadow-lg shadow-cyan-500/20 cursor-pointer"
          >
            <Play class="h-5 w-5 fill-current" /> JUGAR
          </button>

          <button
            @click="library.toggleFavorite(game.id)"
            :class="[
              'flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition cursor-pointer',
              fav
                ? 'border-fuchsia-500/50 bg-fuchsia-500/15 text-fuchsia-300'
                : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800',
            ]"
          >
            <Heart :class="['h-4 w-4', fav ? 'fill-current' : '']" />
            {{ fav ? 'En Mi Lista' : 'Mi Lista' }}
          </button>

          <button
            @click="emit('edit', game)"
            class="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm font-semibold text-zinc-200 hover:border-cyan-400/50 hover:text-cyan-300 transition cursor-pointer"
          >
            <Pencil class="h-4 w-4" /> Editar Carátula / Ficha
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
