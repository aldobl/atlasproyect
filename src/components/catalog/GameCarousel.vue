<script setup>
import { ref } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import GameCard from './GameCard.vue'

defineProps({
  title: { type: String, required: true },
  games: { type: Array, required: true },
  accentClass: { type: String, default: 'bg-cyan-400' },
  showCount: { type: Boolean, default: true },
})

const emit = defineEmits(['play', 'detail', 'edit'])
const railRef = ref(null)

function scrollRail(direction) {
  if (!railRef.value) return
  const amount = Math.max(320, railRef.value.clientWidth * 0.75)
  railRef.value.scrollBy({ left: direction * amount, behavior: 'smooth' })
}
</script>

<template>
  <section v-if="games.length" class="relative group/rail">
    <div class="mb-3 flex items-center justify-between">
      <h2 class="text-lg font-extrabold tracking-tight text-white flex items-center gap-2">
        <span :class="['h-5 w-1.5 rounded-full', accentClass]"></span>
        {{ title }}
        <span v-if="showCount" class="text-xs font-mono font-normal text-zinc-500">
          ({{ games.length }})
        </span>
      </h2>

      <div class="hidden sm:flex items-center gap-1.5">
        <button
          @click="scrollRail(-1)"
          class="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-zinc-700 hover:text-white transition cursor-pointer"
          aria-label="Desplazar izquierda"
        >
          <ChevronLeft class="h-4 w-4" />
        </button>
        <button
          @click="scrollRail(1)"
          class="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:border-zinc-700 hover:text-white transition cursor-pointer"
          aria-label="Desplazar derecha"
        >
          <ChevronRight class="h-4 w-4" />
        </button>
      </div>
    </div>

    <div
      ref="railRef"
      class="flex gap-4 overflow-x-auto pb-4 pt-1 no-scrollbar scroll-smooth"
    >
      <GameCard
        v-for="game in games"
        :key="`${game.sourceId}-${game.id}`"
        :game="game"
        @play="emit('play', $event)"
        @detail="emit('detail', $event)"
        @edit="emit('edit', $event)"
      />
    </div>
  </section>
</template>
