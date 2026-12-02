<script setup>
import { ref, reactive } from 'vue'
import { X, Save, ImagePlus, Sparkles, Gamepad2 } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { SYSTEMS, AVAILABLE_CORES, buildLibretroCoverUrl } from '../../services/coreMapper'
import { compressCoverImage } from '../../services/romSourceService'

const props = defineProps({
  game: { type: Object, required: true },
})
const emit = defineEmits(['close'])

const library = useLibraryStore()
const coverError = ref(false)
const uploading = ref(false)

const form = reactive({
  title: props.game.title || '',
  system: props.game.system || 'arcade',
  core: props.game.core || '',
  cover: props.game.cover || '',
  year: props.game.year || '',
  genre: props.game.genre || '',
  description: props.game.description || '',
})

async function handleLocalCover(e) {
  const file = e.target.files?.[0]
  if (!file) return
  uploading.value = true
  coverError.value = false
  try {
    form.cover = await compressCoverImage(file, 360, 0.82)
  } finally {
    uploading.value = false
  }
}

function tryAutoCover() {
  coverError.value = false
  form.cover = buildLibretroCoverUrl(form.title, form.system)
}

function handleSave() {
  library.updateGameOverride(props.game.id, {
    title: form.title.trim() || props.game.title,
    system: form.system,
    core: form.core || null,
    cover: form.cover.trim(),
    year: form.year,
    genre: form.genre.trim() || 'Arcade',
    description: form.description.trim(),
  })
  emit('close')
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <h2 class="text-lg font-bold text-white">Editar Ficha y Carátula</h2>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <form @submit.prevent="handleSave" class="mt-4 space-y-4">
        <div class="flex flex-col sm:flex-row gap-4 items-center sm:items-start rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
          <div class="h-40 w-30 shrink-0 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 flex items-center justify-center">
            <img
              v-if="form.cover && !coverError"
              :src="form.cover"
              alt="Vista previa"
              @error="coverError = true"
              class="h-full w-full object-cover"
            />
            <div v-else class="flex flex-col items-center text-zinc-500 p-2 text-center">
              <Gamepad2 class="h-8 w-8 mb-1" />
              <span class="text-[10px]">{{ coverError ? 'URL no encontrada' : 'Sin carátula' }}</span>
            </div>
          </div>

          <div class="flex-1 w-full space-y-2.5">
            <label class="block text-xs font-semibold text-zinc-300">URL de Carátula (R2 o web)</label>
            <input
              v-model="form.cover"
              @input="coverError = false"
              type="text"
              placeholder="https://... o sube una imagen abajo"
              class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />

            <div class="flex flex-wrap gap-2">
              <label class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700 transition cursor-pointer">
                <ImagePlus class="h-3.5 w-3.5 text-cyan-400" />
                {{ uploading ? 'Comprimiendo...' : 'Subir foto' }}
                <input type="file" accept="image/*" class="hidden" @change="handleLocalCover" />
              </label>

              <button
                type="button"
                @click="tryAutoCover"
                class="inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 px-3 py-1.5 text-xs font-semibold text-fuchsia-300 hover:bg-fuchsia-500/25 transition cursor-pointer"
                title="Busca usando el nombre exacto en el repositorio de Libretro"
              >
                <Sparkles class="h-3.5 w-3.5" /> Auto Libretro
              </button>
            </div>
            <p class="text-[11px] text-zinc-500">
              Tip: Para Auto Libretro usa el título exacto (ej: <code class="text-zinc-300">Cadillacs and Dinosaurs</code>).
            </p>
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-zinc-400 mb-1">Título del Juego</label>
          <input
            v-model="form.title"
            type="text"
            required
            class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-zinc-400 mb-1">Plataforma / Categoría</label>
            <select v-model="form.system" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white">
              <option v-for="(meta, key) in SYSTEMS" :key="key" :value="key">{{ meta.label }}</option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-medium text-zinc-400 mb-1">Núcleo (EmulatorJS Core)</label>
            <select v-model="form.core" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white">
              <option value="">Automático según consola</option>
              <option v-for="c in AVAILABLE_CORES" :key="c.id" :value="c.id">{{ c.label }}</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-zinc-400 mb-1">Género</label>
            <input
              v-model="form.genre"
              type="text"
              placeholder="Beat 'em up, Plataformas..."
              class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-zinc-400 mb-1">Año</label>
            <input
              v-model="form.year"
              type="number"
              placeholder="1993"
              class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label class="block text-xs font-medium text-zinc-400 mb-1">Descripción</label>
          <textarea
            v-model="form.description"
            rows="2"
            placeholder="Breve reseña estilo Netflix..."
            class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
          ></textarea>
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-zinc-800">
          <button
            type="button"
            @click="emit('close')"
            class="rounded-xl border border-zinc-800 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-900 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            class="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-cyan-400 transition cursor-pointer"
          >
            <Save class="h-4 w-4" /> Guardar cambios
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
