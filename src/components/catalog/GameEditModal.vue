<script setup>
import { ref, reactive, computed } from 'vue'
import { X, Save, ImagePlus, Sparkles, Gamepad2, Cloud, EyeOff } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { SYSTEMS, AVAILABLE_CORES, WEBGL_SHADERS, HARDWARE_TIERS, CONTROL_PROFILES, SHELL_THEMES, buildLibretroCoverUrl } from '../../services/coreMapper'
import { compressCoverImage } from '../../services/romSourceService'

const props = defineProps({
  game: { type: Object, required: true },
})
const emit = defineEmits(['close'])

const library = useLibraryStore()
const coverError = ref(false)
const uploading = ref(false)
const saving = ref(false)
const errorMsg = ref('')
const pendingCoverBlob = ref(null)

const willSaveToR2 = computed(
  () => Boolean(!props.game.isLocal && props.game.supportsWorkerAdmin && (library.workerKeys[props.game.sourceUrl] || library.adminKey))
)

const form = reactive({
  title: props.game.title || '',
  system: props.game.system || 'arcade',
  core: props.game.core || '',
  cover: props.game.cover || '',
  biosUrl: props.game.biosUrl || '',
  year: props.game.year || '',
  genre: props.game.genre || '',
  description: props.game.description || '',
  hardwareTier: Number(props.game.hardwareTier || 1),
  vsync: props.game.vsync || 'disabled',
  defaultShader: props.game.defaultShader || 'disabled',
  controlProfile: props.game.controlProfile || 'auto',
  shellTheme: props.game.shellTheme || 'auto',
  hidden: Boolean(props.game.hidden),
})

async function handleLocalCover(e) {
  const file = e.target.files?.[0]
  if (!file) return
  uploading.value = true
  coverError.value = false
  try {
    const { dataUrl, blob } = await compressCoverImage(file, 420, 0.84)
    form.cover = dataUrl
    pendingCoverBlob.value = blob
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    uploading.value = false
  }
}

function tryAutoCover() {
  coverError.value = false
  pendingCoverBlob.value = null
  form.cover = buildLibretroCoverUrl(form.title, form.system)
}

async function handleSave() {
  saving.value = true
  errorMsg.value = ''
  try {
    const patch = {
      title: form.title.trim() || props.game.title,
      system: form.system,
      core: form.core || null,
      cover: form.cover.trim(),
      biosUrl: form.biosUrl.trim(),
      year: form.year,
      genre: form.genre.trim() || 'Arcade',
      description: form.description.trim(),
      hardwareTier: Number(form.hardwareTier),
      vsync: form.vsync,
      defaultShader: form.defaultShader,
      controlProfile: form.controlProfile,
      shellTheme: form.shellTheme,
      hidden: Boolean(form.hidden),
    }

    await library.saveGameAsAdmin(props.game, patch, pendingCoverBlob.value)
    emit('close')
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div>
          <h2 class="text-lg font-bold text-white flex items-center gap-2">
            Configurar Juego
            <span
              v-if="willSaveToR2"
              class="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-bold text-amber-300"
            >
              <Cloud class="h-3 w-3" /> {{ game.sourceName || 'Cloudflare R2' }}
            </span>
          </h2>
          <p class="text-[11px] text-zinc-400">
            {{
              willSaveToR2
                ? 'Se publicará directo en el bucket R2 de este juego para todos los jugadores.'
                : 'Desbloquea tu ADMIN_KEY en Panel Admin -> Clave R2 para publicar globalmente.'
            }}
          </p>
        </div>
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
            <label class="block text-xs font-semibold text-zinc-300">Carátula (se guarda en R2 para todos)</label>
            <input
              v-model="form.cover"
              @input="coverError = false; pendingCoverBlob = null"
              type="text"
              placeholder="https://... o sube una imagen abajo"
              class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />

            <div class="flex flex-wrap gap-2">
              <label class="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500/25 transition cursor-pointer">
                <ImagePlus class="h-3.5 w-3.5" />
                {{ uploading ? 'Procesando...' : 'Subir carátula' }}
                <input type="file" accept="image/*" class="hidden" @change="handleLocalCover" />
              </label>

              <button
                type="button"
                @click="tryAutoCover"
                class="inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 px-3 py-1.5 text-xs font-semibold text-fuchsia-300 hover:bg-fuchsia-500/25 transition cursor-pointer"
              >
                <Sparkles class="h-3.5 w-3.5" /> Auto Libretro
              </button>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div class="sm:col-span-2">
            <label class="block text-xs font-medium text-zinc-400 mb-1">Título del Juego</label>
            <input
              v-model="form.title"
              type="text"
              required
              class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <label class="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 cursor-pointer">
            <span class="flex items-center gap-1.5"><EyeOff class="h-3.5 w-3.5 text-amber-400" /> Borrador</span>
            <input v-model="form.hidden" type="checkbox" class="accent-amber-400" />
          </label>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-zinc-400 mb-1">Plataforma</label>
            <select v-model="form.system" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white">
              <option v-for="(meta, key) in SYSTEMS" :key="key" :value="key">{{ meta.label }}</option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-medium text-zinc-400 mb-1">Núcleo fijo para jugadores</label>
            <select v-model="form.core" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white">
              <option value="">Automático según plataforma</option>
              <option v-for="c in AVAILABLE_CORES" :key="c.id" :value="c.id">{{ c.label }}</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Nivel de Hardware</label>
            <select v-model.number="form.hardwareTier" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-white">
              <option v-for="t in HARDWARE_TIERS" :key="t.id" :value="t.id">{{ t.short }} (Nivel {{ t.id }})</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">VSync por defecto</label>
            <select v-model="form.vsync" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-white">
              <option value="disabled">Desactivado (Rápido)</option>
              <option value="enabled">Activado</option>
            </select>
          </div>

          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Shader WebGL inicial</label>
            <select v-model="form.defaultShader" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-white">
              <option v-for="sh in WEBGL_SHADERS" :key="sh.id" :value="sh.id">{{ sh.label }}</option>
            </select>
          </div>
        </div>

        <!-- Perfil de Botones y Carcasa personalizados por el Admin -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Botones en Carcasa Atlas</label>
            <select v-model="form.controlProfile" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-white">
              <option v-for="cp in CONTROL_PROFILES" :key="cp.id" :value="cp.id">{{ cp.label }}</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-semibold text-zinc-400 mb-1">Diseño de Carcasa</label>
            <select v-model="form.shellTheme" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-white">
              <option v-for="st in SHELL_THEMES" :key="st.id" :value="st.id">{{ st.label }}</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-zinc-400 mb-1">Género</label>
            <input
              v-model="form.genre"
              type="text"
              placeholder="Beat 'em up, RPG..."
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
            placeholder="Breve reseña visible para los jugadores..."
            class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
          ></textarea>
        </div>

        <p v-if="errorMsg" class="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
          {{ errorMsg }}
        </p>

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
            :disabled="saving"
            class="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-5 py-2 text-sm font-bold text-zinc-950 hover:bg-cyan-400 disabled:opacity-50 transition cursor-pointer"
          >
            <Save class="h-4 w-4" />
            {{ saving ? 'Guardando...' : willSaveToR2 ? 'Publicar en R2' : 'Guardar local' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
