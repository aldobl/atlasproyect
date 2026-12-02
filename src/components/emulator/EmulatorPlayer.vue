<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import {
  X,
  Maximize2,
  SlidersHorizontal,
  Tv,
  Cpu,
  RotateCcw,
  Sparkles,
  Save,
  FolderOpen,
  Gauge,
  WifiOff,
} from 'lucide-vue-next'
import { getCoreForGame, SYSTEMS, WEBGL_SHADERS, AVAILABLE_CORES } from '../../services/coreMapper'
import { saveQuickState, loadQuickState } from '../../services/saveStateService'
import { getOfflineRomRecord } from '../../services/offlineRomService'
import { useLibraryStore } from '../../stores/libraryStore'
import { useLobbyStore } from '../../stores/lobbyStore'

const props = defineProps({
  game: { type: Object, required: true },
})
const emit = defineEmits(['close'])

const library = useLibraryStore()
const lobby = useLobbyStore()
const containerRef = ref(null)
const iframeRef = ref(null)
const showSettings = ref(false)
const reloadCounter = ref(0)
const hasQuickSave = ref(false)
const toastMsg = ref('')
let toastTimer = null

// Resolución de ROM desde bóveda offline (si existe) o desde R2
const readyToMount = ref(false)
const usingOfflineCache = ref(false)
const resolvedRomUrl = ref('')
const resolvedBiosUrl = ref('')
const createdBlobUrls = []

// Aplica los ajustes preconfigurados por el Admin para este juego
const activeCore = ref(getCoreForGame(props.game))
const activeShader = ref(props.game.defaultShader || library.emuPrefs.shader || 'disabled')
const activeVsync = ref(props.game.vsync || library.emuPrefs.vsync || 'disabled')

const systemLabel = computed(() => SYSTEMS[props.game.system]?.label || props.game.system)
const prefs = computed(() => library.emuPrefs)

function toAbsoluteUrl(u) {
  if (!u || u.startsWith('blob:') || /^https?:\/\//i.test(u)) return u
  return new URL(u, window.location.href).href
}

const originalFileName = computed(() => {
  if (props.game.fileName) return props.game.fileName
  try {
    const cleanUrl = props.game.romUrl.split('?')[0]
    const lastPart = decodeURIComponent(cleanUrl.split('/').pop() || '')
    if (lastPart.includes('.')) return lastPart
  } catch {}
  return ''
})

const numericGameId = computed(() => {
  const key = (originalFileName.value || props.game.id || 'game').toLowerCase()
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  }
  return (hash % 899999) + 100000
})

const dataPath = computed(() => {
  if (prefs.value.dataSource === 'local') {
    return new URL('./emulatorjs/data/', window.location.href).href
  }
  return 'https://cdn.emulatorjs.org/stable/data/'
})

const iframeHtml = computed(() => {
  if (!readyToMount.value) return ''
  void reloadCounter.value

  const safeRom = JSON.stringify(toAbsoluteUrl(resolvedRomUrl.value))
  const safeBios = resolvedBiosUrl.value ? JSON.stringify(toAbsoluteUrl(resolvedBiosUrl.value)) : '""'
  const safeCore = JSON.stringify(activeCore.value)
  const safeFileName = JSON.stringify(originalFileName.value)
  const isArcade = ['fbneo', 'mame2003_plus', 'fbalpha2012_cps1', 'fbalpha2012_cps2'].includes(activeCore.value)
  const ejsGameName = isArcade && originalFileName.value ? originalFileName.value : props.game.title
  const safeName = JSON.stringify(ejsGameName)
  const safeShader = JSON.stringify(activeShader.value)
  const safeVsync = JSON.stringify(activeVsync.value)
  const safeDataPath = JSON.stringify(dataPath.value)
  const safeNetplay = JSON.stringify(lobby.netplayServerUrl || '')
  const safeGameId = JSON.stringify(numericGameId.value)

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    html, body, #game { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
  </style>
</head>
<body>
  <div id="game"></div>
  <script>
    (async function () {
      let romInput = ${safeRom};
      const origName = ${safeFileName};

      // Si viene de blob: (local/offline) o de URL opaca sin extensión (.zip), reconstruye File con nombre real
      const needsFileWrap =
        origName &&
        typeof romInput === 'string' &&
        (romInput.startsWith('blob:') || !romInput.split('?')[0].endsWith(origName));

      if (needsFileWrap) {
        const res = await fetch(romInput);
        const blob = await res.blob();
        romInput = new File([blob], origName, { type: 'application/octet-stream' });
      }

      window.EJS_player = '#game';
      window.EJS_core = ${safeCore};
      window.EJS_gameUrl = romInput;
      window.EJS_gameName = ${safeName};
      window.EJS_gameID = ${safeGameId};
      if (${safeBios}) window.EJS_biosUrl = ${safeBios};
      if (${safeNetplay}) window.EJS_netplayUrl = ${safeNetplay};
      window.EJS_pathtodata = ${safeDataPath};
      window.EJS_language = 'es-ES';
      window.EJS_color = '#06b6d4';
      window.EJS_startOnLoaded = true;
      window.EJS_threads = false;
      window.EJS_AdUrl = '';
      window.EJS_defaultOptions = {
        shader: ${safeShader},
        vsync: ${safeVsync},
        'save-state-location': 'browser'
      };

      window.addEventListener('message', async (ev) => {
        const emu = window.EJS_emulator;
        if (!emu || !emu.gameManager) {
          window.parent.postMessage({ type: 'ejs-toast', text: 'Espera a que inicie el juego para guardar' }, '*');
          return;
        }
        if (ev.data?.type === 'ejs-quick-save') {
          try {
            const raw = await emu.gameManager.getState();
            const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
            window.parent.postMessage({ type: 'ejs-save-data', state: bytes }, '*');
          } catch {
            window.parent.postMessage({ type: 'ejs-toast', text: 'Este núcleo no permitió guardar estado' }, '*');
          }
        }
        if (ev.data?.type === 'ejs-quick-load' && ev.data.state) {
          try {
            const bytes = ev.data.state instanceof Uint8Array ? ev.data.state : new Uint8Array(ev.data.state);
            emu.gameManager.loadState(bytes);
            window.parent.postMessage({ type: 'ejs-toast', text: 'Partida cargada' }, '*');
          } catch {
            window.parent.postMessage({ type: 'ejs-toast', text: 'Error al cargar la partida' }, '*');
          }
        }
      });

      const loader = document.createElement('script');
      loader.src = ${safeDataPath} + 'loader.js';
      loader.onerror = () => {
        window.parent.postMessage({ type: 'ejs-toast', text: 'No se pudo cargar EmulatorJS (revisa conexión)' }, '*');
      };
      document.body.appendChild(loader);
    })();
  <\/script>
</body>
</html>`
})

function showToast(text) {
  toastMsg.value = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toastMsg.value = ''), 2600)
}

function triggerQuickSave() {
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-quick-save' }, '*')
}

async function triggerQuickLoad() {
  const saved = await loadQuickState(props.game.id)
  if (!saved?.state) {
    showToast('Aún no hay guardado rápido para este juego')
    return
  }
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-quick-load', state: saved.state }, '*')
}

async function handleIframeMessage(ev) {
  if (ev.data?.type === 'ejs-save-data' && ev.data.state) {
    await saveQuickState(props.game.id, ev.data.state, { synced: false })
    hasQuickSave.value = true
    showToast(
      library.isOnline
        ? 'Partida guardada (Slot Rápido)'
        : 'Guardado Offline (pendiente de sincronizar)'
    )
  } else if (ev.data?.type === 'ejs-toast' && ev.data.text) {
    showToast(ev.data.text)
  }
}

onMounted(async () => {
  window.addEventListener('message', handleIframeMessage)

  // Verifica si el juego existe en la bóveda offline para cargarlo instantáneo sin red
  const offlineRec = await getOfflineRomRecord(props.game.id).catch(() => null)
  if (offlineRec?.romBlob) {
    const romObjUrl = URL.createObjectURL(offlineRec.romBlob)
    createdBlobUrls.push(romObjUrl)
    resolvedRomUrl.value = romObjUrl
    if (offlineRec.biosBlob) {
      const biosObjUrl = URL.createObjectURL(offlineRec.biosBlob)
      createdBlobUrls.push(biosObjUrl)
      resolvedBiosUrl.value = biosObjUrl
    }
    usingOfflineCache.value = true
  } else {
    resolvedRomUrl.value = props.game.romUrl
    resolvedBiosUrl.value = props.game.biosUrl || ''
  }

  const existing = await loadQuickState(props.game.id).catch(() => null)
  hasQuickSave.value = Boolean(existing?.state)
  readyToMount.value = true
})

onUnmounted(() => {
  window.removeEventListener('message', handleIframeMessage)
  clearTimeout(toastTimer)
  for (const u of createdBlobUrls) URL.revokeObjectURL(u)
})

function cycleCrtOverlay() {
  const order = ['off', 'light', 'strong']
  const next = order[(order.indexOf(prefs.value.crtOverlay) + 1) % order.length]
  library.updateEmuPrefs({ crtOverlay: next })
}

function setVsync(mode) {
  activeVsync.value = mode
  library.updateEmuPrefs({ vsync: mode })
  reloadCounter.value++
}

function applyWebGLShader(shaderId) {
  activeShader.value = shaderId
  library.updateEmuPrefs({ shader: shaderId })
  reloadCounter.value++
}

function switchCore(coreId) {
  activeCore.value = coreId
  if (library.isAdmin) {
    library.saveGameAsAdmin(props.game, { core: coreId }).catch(() => {})
  }
  reloadCounter.value++
}

function restartEmulator() {
  reloadCounter.value++
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    containerRef.value?.requestFullscreen?.()
  } else {
    document.exitFullscreen?.()
  }
}

const crtLabel = computed(() => {
  if (prefs.value.crtOverlay === 'strong') return 'CRT Alto'
  if (prefs.value.crtOverlay === 'light') return 'CRT Suave'
  return 'CRT Off'
})
</script>

<template>
  <div ref="containerRef" class="fixed inset-0 z-50 flex flex-col bg-black">
    <header class="relative z-20 flex items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/95 px-2.5 sm:px-4 py-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="flex h-2.5 w-2.5 rounded-full bg-cyan-400 animate-pulse shrink-0"></span>
        <div class="truncate">
          <h2 class="text-xs sm:text-base font-bold text-white truncate flex items-center gap-1.5">
            {{ game.title }}
            <span
              v-if="usingOfflineCache"
              class="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300"
            >
              <WifiOff class="h-2.5 w-2.5" /> OFFLINE
            </span>
          </h2>
          <p class="text-[10px] sm:text-[11px] text-zinc-400 flex items-center gap-1">
            <Cpu class="w-3 h-3 text-cyan-400 shrink-0" />
            <span class="truncate">{{ systemLabel }} · {{ activeCore }}</span>
          </p>
        </div>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <button
          @click="triggerQuickSave"
          class="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
          title="Guardar estado rápido"
        >
          <Save class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Guardar</span>
        </button>

        <button
          @click="triggerQuickLoad"
          :class="[
            'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer',
            hasQuickSave
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
              : 'border-zinc-800 bg-zinc-900 text-zinc-500',
          ]"
          title="Cargar último guardado rápido"
        >
          <FolderOpen class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Cargar</span>
        </button>

        <button
          @click="cycleCrtOverlay"
          :class="[
            'hidden sm:flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer',
            prefs.crtOverlay !== 'off'
              ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white',
          ]"
        >
          <Tv class="w-3.5 h-3.5" /> {{ crtLabel }}
        </button>

        <button
          @click="showSettings = !showSettings"
          :class="[
            'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer',
            showSettings
              ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
              : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800',
          ]"
        >
          <SlidersHorizontal class="w-3.5 h-3.5" />
          <span class="hidden md:inline">Ajustes</span>
        </button>

        <button
          @click="toggleFullscreen"
          class="hidden sm:block rounded-lg bg-zinc-800 p-1.5 text-zinc-200 hover:bg-zinc-700 cursor-pointer"
          title="Pantalla completa"
        >
          <Maximize2 class="w-4 h-4" />
        </button>

        <button
          @click="emit('close')"
          class="flex items-center gap-1 rounded-lg bg-red-600/90 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
        >
          <X class="w-4 h-4" />
          <span class="hidden sm:inline">Salir</span>
        </button>
      </div>
    </header>

    <div
      v-if="toastMsg"
      class="pointer-events-none fixed top-14 left-1/2 z-50 -translate-x-1/2 rounded-full border border-cyan-400/40 bg-zinc-950/95 px-4 py-1.5 text-xs font-bold text-cyan-300 shadow-lg"
    >
      {{ toastMsg }}
    </div>

    <div class="relative flex-1 flex items-center justify-center bg-zinc-950 overflow-hidden p-0 sm:p-2">
      <div
        :class="[
          'relative h-full bg-black overflow-hidden transition-all duration-300',
          prefs.aspectRatio === '4:3'
            ? 'w-full sm:w-auto sm:aspect-[4/3] max-w-full rounded-none sm:rounded-2xl'
            : 'w-full',
          prefs.aspectRatio === '4:3' && prefs.bezel ? 'sm:arcade-bezel' : '',
        ]"
      >
        <iframe
          v-if="readyToMount"
          ref="iframeRef"
          :key="reloadCounter"
          :srcdoc="iframeHtml"
          class="h-full w-full border-0"
          allow="autoplay; fullscreen; gamepad"
        ></iframe>

        <div v-if="prefs.crtOverlay === 'light'" class="pointer-events-none absolute inset-0 crt-scanlines-light crt-vignette"></div>
        <div v-if="prefs.crtOverlay === 'strong'" class="pointer-events-none absolute inset-0 crt-scanlines-strong crt-vignette"></div>
      </div>

      <!-- Ajustes de Cabina (opciones técnicas avanzadas solo en Modo Admin) -->
      <aside
        v-if="showSettings"
        class="absolute top-2 right-2 bottom-2 z-30 w-80 max-w-[92vw] overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950/95 p-4 backdrop-blur-xl shadow-2xl space-y-5"
      >
        <div class="flex items-center justify-between border-b border-zinc-800 pb-2.5">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <SlidersHorizontal class="h-4 w-4 text-cyan-400" /> Ajustes de Cabina
          </h3>
          <button @click="showSettings = false" class="text-zinc-400 hover:text-white cursor-pointer">
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="space-y-2">
          <label class="text-xs font-bold uppercase tracking-wider text-zinc-400">Filtro CRT Instantáneo</label>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="opt in [
                { id: 'off', label: 'Off' },
                { id: 'light', label: 'Suave' },
                { id: 'strong', label: 'Intenso' },
              ]"
              :key="opt.id"
              @click="library.updateEmuPrefs({ crtOverlay: opt.id })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', prefs.crtOverlay === opt.id ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="space-y-2">
          <label class="text-xs font-bold uppercase tracking-wider text-zinc-400">Pantalla</label>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              @click="library.updateEmuPrefs({ aspectRatio: '4:3' })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', prefs.aspectRatio === '4:3' ? 'bg-fuchsia-500 text-white' : 'bg-zinc-900 text-zinc-400']"
            >
              4:3 Clásico
            </button>
            <button
              @click="library.updateEmuPrefs({ aspectRatio: 'full' })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', prefs.aspectRatio === 'full' ? 'bg-fuchsia-500 text-white' : 'bg-zinc-900 text-zinc-400']"
            >
              Completa
            </button>
          </div>
          <label class="flex items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-300 cursor-pointer">
            <span>Marco neón arcade (4:3)</span>
            <input
              type="checkbox"
              :checked="prefs.bezel"
              @change="library.updateEmuPrefs({ bezel: $event.target.checked })"
              class="accent-cyan-400"
            />
          </label>
        </div>

        <div class="space-y-2">
          <label class="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
            <Sparkles class="h-3.5 w-3.5 text-amber-400" /> Shader WebGL
          </label>
          <div class="space-y-1.5">
            <button
              v-for="sh in WEBGL_SHADERS"
              :key="sh.id"
              @click="applyWebGLShader(sh.id)"
              :class="['w-full rounded-xl border p-2 text-left cursor-pointer', activeShader === sh.id ? 'border-cyan-400 bg-cyan-500/10' : 'border-zinc-800 bg-zinc-900/70']"
            >
              <p class="text-xs font-bold text-white">{{ sh.label }}</p>
              <p class="text-[11px] text-zinc-400">{{ sh.desc }}</p>
            </button>
          </div>
        </div>

        <!-- Controles avanzados visibles para Admin o ROMs locales -->
        <div v-if="library.isAdmin || game.isLocal" class="space-y-4 border-t border-amber-500/30 pt-3">
          <p class="text-[10px] font-bold uppercase tracking-wider text-amber-300">Controles de Administrador</p>

          <div class="space-y-2">
            <label class="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Gauge class="h-3.5 w-3.5 text-cyan-400" /> VSync
            </label>
            <div class="grid grid-cols-2 gap-1.5">
              <button
                @click="setVsync('disabled')"
                :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', activeVsync !== 'enabled' ? 'bg-emerald-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
              >
                Off (Rápido)
              </button>
              <button
                @click="setVsync('enabled')"
                :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', activeVsync === 'enabled' ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
              >
                On
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <label class="text-xs font-bold uppercase tracking-wider text-zinc-400">Núcleo de Emulación</label>
            <select
              :value="activeCore"
              @change="switchCore($event.target.value)"
              class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-white"
            >
              <option v-for="c in AVAILABLE_CORES" :key="c.id" :value="c.id">{{ c.label }}</option>
            </select>
          </div>
        </div>

        <button
          @click="restartEmulator"
          class="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
        >
          <RotateCcw class="h-3.5 w-3.5" /> Reiniciar máquina
        </button>
      </aside>
    </div>
  </div>
</template>
