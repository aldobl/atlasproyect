<script setup>
import { ref } from 'vue'

defineProps({
  sizeClass: { type: String, default: 'h-9 w-9' },
  roundedClass: { type: String, default: 'rounded-xl' },
})

// Intenta cargar primero tu logo personalizado (public/logo.png); si aún no existe usa public/logo.svg
const useFallback = ref(false)
</script>

<template>
  <div
    :class="[
      'relative overflow-hidden shrink-0 border border-cyan-500/30 bg-zinc-900 shadow-lg shadow-cyan-500/10 flex items-center justify-center',
      sizeClass,
      roundedClass,
    ]"
  >
    <img
      v-if="!useFallback"
      src="./logo.png"
      alt="AtlasProyect"
      class="h-full w-full object-contain"
      @error="useFallback = true"
    />
    <img
      v-else
      src="./logo.svg"
      alt="AtlasProyect"
      class="h-full w-full object-contain"
    />
  </div>
</template>
