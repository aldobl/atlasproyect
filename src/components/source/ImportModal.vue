<script setup>
import { ref } from 'vue'
import { X, Upload, FileJson, Download, AlertTriangle, ShieldCheck } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'
import { SYSTEMS } from '../../services/coreMapper'

const emit = defineEmits(['close', 'open-admin'])
const library = useLibraryStore()
const auth = useAuthStore()

const activeTab = ref('rom')
const selectedSystem = ref('')
const selectedBiosFile = ref(null)
const statusMsg = ref('')
const warningMsg = ref('')

function handleBiosSelect(e) {
  selectedBiosFile.value = e.target.files?.[0] || null
}

async function handleRomUpload(e) {
  const files = Array.from(e.target.files || [])
  if (!files.length) return
  warningMsg.value = ''
  let lastResult = null

  for (const file of files) {
    lastResult = await library.addLocalRomFile(file, selectedSystem.value || null, selectedBiosFile.value)
    if (lastResult.warning) warningMsg.value = lastResult.warning
  }

  const sysLabel = SYSTEMS[lastResult?.detectedSystem]?.label || lastResult?.detectedSystem
  statusMsg.value = `${files.length} ROM(s) lista(s). Consola detectada: ${sysLabel}.`

  if (files.length === 1 && lastResult?.game && !warningMsg.value) {
    emit('close')
    library.launchGame(lastResult.game)
  }
}

function handleJsonFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  warningMsg.value = ''
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result)
      const cat = library.importJsonObject(parsed)
      statusMsg.value = `Importados ${cat.games.length} juegos desde archivo JSON.`
    } catch {
      warningMsg.value = 'El archivo seleccionado no es un JSON válido.'
    }
  }
  reader.readAsText(file)
}
</script>

<template>
  <div
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <h2 class="text-lg font-bold text-white">Cargar tu propia ROM</h2>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Pestaña JSON solo visible para Administrador -->
      <div v-if="auth.isAdmin" class="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-zinc-900 p-1 text-xs sm:text-sm">
        <button
          @click="activeTab = 'rom'"
          :class="['flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition cursor-pointer', activeTab === 'rom' ? 'bg-cyan-500 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white']"
        >
          <Upload class="h-4 w-4" /> Archivo ROM
        </button>
        <button
          @click="activeTab = 'json'"
          :class="['flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition cursor-pointer', activeTab === 'json' ? 'bg-cyan-500 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white']"
        >
          <FileJson class="h-4 w-4" /> JSON (Admin)
        </button>
      </div>

      <!-- ROM Local directa -->
      <div v-if="activeTab === 'rom'" class="mt-5 space-y-4">
        <div>
          <label class="block text-xs font-medium text-zinc-400 mb-1">Consola (auto-detecta incluso dentro de .zip)</label>
          <select v-model="selectedSystem" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white">
            <option value="">Auto-detectar (.gba, .nes, .sfc, .md, .zip...)</option>
            <option v-for="(meta, key) in SYSTEMS" :key="key" :value="key">{{ meta.label }}</option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-medium text-zinc-400 mb-1">BIOS opcional (solo para Neo Geo, CPS-1 QSound o PS1)</label>
          <input
            type="file"
            @change="handleBiosSelect"
            class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-cyan-300"
          />
        </div>

        <label class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-900/50 p-7 text-center hover:border-cyan-400 transition">
          <Upload class="h-8 w-8 text-cyan-400 mb-2" />
          <span class="text-sm font-semibold text-white">Elegir ROM(s) desde tu dispositivo</span>
          <span class="mt-1 text-xs text-zinc-400">Se ejecuta localmente en tu navegador sin subir archivos</span>
          <input type="file" multiple class="hidden" @change="handleRomUpload" />
        </label>
      </div>

      <!-- JSON solo Admin -->
      <div v-if="activeTab === 'json' && auth.isAdmin" class="mt-5 space-y-4">
        <label class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-900/50 p-7 text-center hover:border-cyan-400 transition">
          <FileJson class="h-8 w-8 text-amber-400 mb-2" />
          <span class="text-sm font-semibold text-white">Probar archivo catalog.json local</span>
          <span class="mt-1 text-xs text-zinc-400">Para guardarlo permanentemente usa Panel Admin → Fuentes R2 / JSON</span>
          <input type="file" accept=".json" class="hidden" @change="handleJsonFile" />
        </label>

        <div v-if="library.games.length" class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-bold text-white">Exportar respaldo JSON</p>
            <p class="text-[11px] text-zinc-400">Descarga una copia del catálogo actual.</p>
          </div>
          <button
            @click="library.exportCatalogJson()"
            class="flex items-center gap-1.5 shrink-0 rounded-lg bg-zinc-800 px-3 py-2 text-xs font-bold text-cyan-300 hover:bg-zinc-700 transition cursor-pointer"
          >
            <Download class="h-3.5 w-3.5" /> Exportar
          </button>
        </div>
      </div>

      <!-- Atajo Panel Admin: SOLO visible si el usuario autenticado ES Admin -->
      <div
        v-if="auth.isAdmin"
        class="mt-5 flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-2.5 text-xs"
      >
        <span class="text-zinc-300">Administrar Workers Cloudflare y usuarios</span>
        <button
          @click="emit('close'); emit('open-admin')"
          class="flex items-center gap-1 font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
        >
          <ShieldCheck class="h-3.5 w-3.5" /> Abrir Panel Admin
        </button>
      </div>

      <p v-if="warningMsg" class="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
        <AlertTriangle class="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
        <span>{{ warningMsg }}</span>
      </p>

      <p v-if="statusMsg" class="mt-4 rounded-lg bg-zinc-900 p-3 text-xs text-cyan-300">
        {{ statusMsg }}
      </p>
    </div>
  </div>
</template>
