<script setup>
import { ref } from 'vue'
import { X, Upload, Link2, FileJson, Copy, Check, Trash2, Download, AlertTriangle } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { SYSTEMS } from '../../services/coreMapper'

const emit = defineEmits(['close'])
const library = useLibraryStore()

const activeTab = ref('r2')
const selectedSystem = ref('')
const selectedBiosFile = ref(null)
const remoteUrl = ref('')
const statusMsg = ref('')
const warningMsg = ref('')
const copiedUrl = ref('')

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
  statusMsg.value = `${files.length} ROM(s) agregada(s). Detectado: ${sysLabel}.`

  if (files.length === 1 && lastResult?.game && !warningMsg.value) {
    emit('close')
    library.openDetail(lastResult.game)
  }
}

async function handleConnectRemote() {
  if (!remoteUrl.value.trim()) return
  statusMsg.value = ''
  warningMsg.value = ''
  try {
    const cat = await library.addRemoteSource(remoteUrl.value.trim())
    statusMsg.value = `Conectado: "${cat.name}" (${cat.games.length} juegos).`
    remoteUrl.value = ''
  } catch (err) {
    warningMsg.value = `No se pudo conectar (${err.message}). Revisa que la URL sea pública y tenga CORS habilitado.`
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
      statusMsg.value = `Importados ${cat.games.length} juegos desde JSON.`
    } catch {
      warningMsg.value = 'El archivo seleccionado no es un JSON válido.'
    }
  }
  reader.readAsText(file)
}

async function copyShareLink(sourceUrl) {
  const link = library.getShareableLink(sourceUrl)
  await navigator.clipboard.writeText(link)
  copiedUrl.value = sourceUrl
  setTimeout(() => (copiedUrl.value = ''), 2000)
}
</script>

<template>
  <div
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <h2 class="text-lg font-bold text-white">Conectar Cloudflare R2 o ROMs</h2>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <div class="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-zinc-900 p-1 text-xs sm:text-sm">
        <button
          @click="activeTab = 'r2'"
          :class="['flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition cursor-pointer', activeTab === 'r2' ? 'bg-cyan-500 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white']"
        >
          <Link2 class="h-4 w-4" /> Cloudflare R2
        </button>
        <button
          @click="activeTab = 'rom'"
          :class="['flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition cursor-pointer', activeTab === 'rom' ? 'bg-cyan-500 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white']"
        >
          <Upload class="h-4 w-4" /> ROM Local
        </button>
        <button
          @click="activeTab = 'json'"
          :class="['flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition cursor-pointer', activeTab === 'json' ? 'bg-cyan-500 text-zinc-950 font-bold' : 'text-zinc-400 hover:text-white']"
        >
          <FileJson class="h-4 w-4" /> JSON
        </button>
      </div>

      <div v-if="activeTab === 'r2'" class="mt-5 space-y-4">
        <p class="text-xs text-zinc-400 leading-relaxed">
          Pega el enlace de tu <strong class="text-cyan-300">Cloudflare Worker</strong> (catálogo automático) o el enlace directo a tu <code class="text-zinc-200">catalog.json</code> en R2.
        </p>
        <div class="flex gap-2">
          <input
            v-model="remoteUrl"
            @keyup.enter="handleConnectRemote"
            type="url"
            placeholder="https://tu-worker.workers.dev"
            class="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
          />
          <button
            @click="handleConnectRemote"
            :disabled="library.loading"
            class="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
          >
            {{ library.loading ? '...' : 'Conectar' }}
          </button>
        </div>

        <div v-if="library.remoteSources.length" class="space-y-2 pt-2 border-t border-zinc-800">
          <p class="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Servidores Conectados</p>
          <div
            v-for="src in library.remoteSources"
            :key="src"
            class="flex items-center justify-between gap-2 rounded-lg bg-zinc-900 px-3 py-2 text-xs"
          >
            <span class="truncate text-zinc-300">{{ src }}</span>
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                @click="copyShareLink(src)"
                class="flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-cyan-300 hover:bg-zinc-700 cursor-pointer"
                title="Copiar enlace directo para abrir desde cualquier dispositivo"
              >
                <Check v-if="copiedUrl === src" class="h-3.5 w-3.5 text-emerald-400" />
                <Copy v-else class="h-3.5 w-3.5" />
                {{ copiedUrl === src ? 'Copiado' : 'Link' }}
              </button>
              <button
                @click="library.removeRemoteSource(src)"
                class="rounded bg-zinc-800 p-1 text-zinc-400 hover:text-red-400 cursor-pointer"
                title="Desconectar fuente"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="activeTab === 'rom'" class="mt-5 space-y-4">
        <div>
          <label class="block text-xs font-medium text-zinc-400 mb-1">Consola (auto-detecta incluso dentro de .zip)</label>
          <select v-model="selectedSystem" class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white">
            <option value="">Auto-detectar (lee el interior de archivos .zip)</option>
            <option v-for="(meta, key) in SYSTEMS" :key="key" :value="key">{{ meta.label }}</option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-medium text-zinc-400 mb-1">BIOS opcional (ej: neogeo.zip o qsound_hle.zip)</label>
          <input
            type="file"
            @change="handleBiosSelect"
            class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-cyan-300"
          />
        </div>

        <label class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-900/50 p-7 text-center hover:border-cyan-400 transition">
          <Upload class="h-8 w-8 text-cyan-400 mb-2" />
          <span class="text-sm font-semibold text-white">Seleccionar archivo(s) ROM</span>
          <span class="mt-1 text-xs text-zinc-400">Detecta .nes/.sfc/.gba dentro de .zip y valida romsets arcade</span>
          <input type="file" multiple class="hidden" @change="handleRomUpload" />
        </label>
      </div>

      <div v-if="activeTab === 'json'" class="mt-5 space-y-4">
        <label class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-900/50 p-7 text-center hover:border-cyan-400 transition">
          <FileJson class="h-8 w-8 text-amber-400 mb-2" />
          <span class="text-sm font-semibold text-white">Importar lista catalog.json</span>
          <span class="mt-1 text-xs text-zinc-400">Las URLs dentro del JSON deben apuntar a tu servidor R2</span>
          <input type="file" accept=".json" class="hidden" @change="handleJsonFile" />
        </label>

        <div v-if="library.games.length" class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-bold text-white">Exportar catálogo editado</p>
            <p class="text-[11px] text-zinc-400">Descarga tu catalog.json con títulos, núcleos y carátulas.</p>
          </div>
          <button
            @click="library.exportCatalogJson()"
            class="flex items-center gap-1.5 shrink-0 rounded-lg bg-zinc-800 px-3 py-2 text-xs font-bold text-cyan-300 hover:bg-zinc-700 transition cursor-pointer"
          >
            <Download class="h-3.5 w-3.5" /> Exportar
          </button>
        </div>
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
