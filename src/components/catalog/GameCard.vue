<script setup>
import { computed } from 'vue'
import { Play, Gamepad2, HardDrive, Heart, Pencil, DownloadCloud, EyeOff } from 'lucide-vue-next'
import { SYSTEMS } from '../../services/coreMapper'
import { useLibraryStore } from '../../stores/libraryStore'

const props = defineProps({
  game: { type: Object, required: true },
})
const emit = defineEmits(['play', 'detail', 'edit'])

const library = useLibraryStore()
const sysMeta = computed(() => SYSTEMS[props.game.system] || SYSTEMS.arcade)
const fav = computed(() => library.isFavorite(props.game.id))
const canEdit = computed(() => library.isAdmin || props.game.isLocal)
</script>

<template>
  <article
    @click="emit('detail', game)"
    :class="[
      'group relative w-40 sm:w-48 shrink-0 cursor-pointer overflow-hidden rounded-2xl border bg-zinc-900 transition-all duration-300 hover:-translate-y-1.5 hover:border-cyan-400/60 hover:shadow-[0_0_28px_rgba(6,182,212,0.22)]',
      game.hidden ? 'border-amber-500/50 opacity-75' : 'border-zinc-800/90',
    ]"
  >
    <div class="relative aspect-[3/4] w-full overflow-hidden bg-zinc-950">
      <img
        v-if="game.cover"
        :src="game.cover"
        :alt="game.title"
        loading="lazy"
        class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <div
        v-else
        :class="['flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-4 text-center relative', sysMeta.color]"
      >
        <div class="absolute inset-0 bg-black/25"></div>
        <Gamepad2 class="relative z-10 h-11 w-11 text-white/90 mb-2 drop-shadow" />
        <span class="relative z-10 text-xs font-black uppercase tracking-widest text-white line-clamp-3 drop-shadow">
          {{ game.title }}
        </span>
      </div>

      <div class="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-zinc-950/90 to-transparent"></div>

      <div class="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <button
          @click.stop="emit('play', game)"
          class="flex h-12 w-12 items-center justify-center rounded-full bg-cyan-400 text-zinc-950 shadow-lg shadow-cyan-500/40 hover:scale-110 transition cursor-pointer"
          title="Jugar directamente"
        >
          <Play class="h-6 w-6 fill-current ml-0.5" />
        </button>
      </div>

      <div class="absolute top-2 left-2 flex items-center gap-1">
        <span
          v-if="game.rank"
          :class="[
            'rounded-md px-1.5 py-0.5 text-[10px] font-black shadow',
            game.rank === 1 ? 'bg-amber-400 text-zinc-950' : game.rank === 2 ? 'bg-zinc-200 text-zinc-950' : game.rank === 3 ? 'bg-orange-500 text-zinc-950' : 'bg-zinc-950/85 text-amber-300 border border-amber-500/40',
          ]"
        >
          #{{ game.rank }}
        </span>
        <span
          :class="['rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md', sysMeta.badge]"
        >
          {{ game.system }}
        </span>
      </div>

      <div class="absolute top-2 right-2 flex flex-col gap-1.5">
        <button
          @click.stop="library.toggleFavorite(game.id)"
          :class="[
            'rounded-lg p-1.5 backdrop-blur-md transition cursor-pointer',
            fav
              ? 'bg-fuchsia-500/80 text-white'
              : 'bg-zinc-950/75 text-zinc-300 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 hover:text-white',
          ]"
          title="Favorito"
        >
          <Heart :class="['h-3.5 w-3.5', fav ? 'fill-current' : '']" />
        </button>

        <button
          v-if="canEdit"
          @click.stop="emit('edit', game)"
          class="rounded-lg bg-amber-400/90 p-1.5 text-zinc-950 shadow backdrop-blur-md hover:bg-amber-300 transition cursor-pointer"
          title="Editar ficha y carátula (Admin)"
        >
          <Pencil class="h-3.5 w-3.5" />
        </button>
      </div>

      <div class="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1">
        <span
          v-if="game.isOfflineReady"
          class="inline-flex items-center gap-1 rounded bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950"
        >
          <DownloadCloud class="h-3 w-3" /> Offline
        </span>
        <span
          v-else-if="game.isLocal"
          class="inline-flex items-center gap-1 rounded bg-zinc-950/80 px-1.5 py-0.5 text-[10px] text-zinc-300 backdrop-blur"
        >
          <HardDrive class="h-3 w-3 text-cyan-400" /> Local
        </span>

        <span
          v-if="game.hidden"
          class="ml-auto inline-flex items-center gap-1 rounded bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950"
        >
          <EyeOff class="h-3 w-3" /> Borrador
        </span>
      </div>
    </div>

    <div class="p-3">
      <h3 class="truncate text-sm font-bold text-zinc-100 group-hover:text-cyan-300 transition">
        {{ game.title }}
      </h3>
      <p class="mt-0.5 flex items-center justify-between text-xs text-zinc-400 gap-2">
        <span class="truncate">{{ game.sourceTag || game.genre || 'Arcade' }}</span>
        <span
          v-if="game.compat"
          :class="['shrink-0 rounded px-1.5 py-0.2 text-[10px] font-bold border', game.compat.color]"
        >
          {{ game.compat.badge }}
        </span>
      </p>
    </div>
  </article>
</template>
