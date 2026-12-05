<script setup>
import { ref } from 'vue'

defineProps({
  sizeClass: { type: String, default: 'h-9 w-9' },
  roundedClass: { type: String, default: 'rounded-xl' },
})

const base = import.meta.env.BASE_URL || './'
const logoPng = `${base}logo.png`
const logoSvg = `${base}logo.svg`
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
      :src="logoPng"
      alt="AtlasProyect"
      class="h-full w-full object-contain"
      @error="useFallback = true"
    />
    <img
      v-else
      :src="logoSvg"
      alt="AtlasProyect"
      class="h-full w-full object-contain"
    />
  </div>
</template>
