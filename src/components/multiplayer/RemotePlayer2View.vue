<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  X,
  Users,
  MessageSquare,
  Zap,
  Maximize2,
  SlidersHorizontal,
  Loader2,
  Gamepad2,
  ChevronUp,
  ChevronDown,
  RefreshCw,
} from 'lucide-vue-next'
import { useAuthStore } from '../../stores/authStore'
import { useLobbyStore } from '../../stores/lobbyStore'
import { useLibraryStore } from '../../stores/libraryStore'
import { createRemotePlayGuest } from '../../services/remotePlayService'
import { SYSTEMS } from '../../services/coreMapper'
import ConsoleShell from '../emulator/ConsoleShell.vue'
import ChatPanel from '../chat/ChatPanel.vue'

const props = defineProps({
  room: { type: Object, required: true },
})
const emit = defineEmits(['close'])

const auth = useAuthStore()
const lobby = useLobbyStore()
const library = useLibraryStore()

const containerRef = ref(null)
const videoRef = ref(null)
const liteImgUrl = ref('')
const viewMode = ref('webrtc') // 'webrtc' | 'lite'
const connState = ref('connecting')
const connText = ref('Conectando con el Jugador 1...')
const showFallbackBtn = ref(false)
const showChat = ref(false)
const showSettings = ref(false)
const hudCollapsed = ref(false)
const unreadChat = ref(0)

let guestClient = null
let fallbackTimer = null

const prefs = computed(() => library.emuPrefs)

// Juego virtual para que ConsoleShell muestre la carcasa y botones exactos del juego de la sala
const roomGame = computed(() => {
  const fromCatalog = library.games.find((g) => g.id === props.room.gameId)
  if (fromCatalog) return fromCatalog
  return {
    id: props.room.gameId,
    title: props.room.gameTitle,
    system: props.room.system || 'arcade',
    cover: props.room.gameCover || '',
    controlProfile: 'auto',
    shellTheme: 'auto',
  }
})

const systemLabel = computed(() => SYSTEMS[roomGame.value.system]?.label || roomGame.value.system)
const isArcadeGame = computed(() => ['arcade', 'mame'].includes(roomGame.value.system))
const showTouchControls = computed(() => prefs.value.controlMode !== 'clean')

watch(
  () => lobby.activeRoomMessages.length,
  (n, o) => {
    if (o !== undefined && n > o && !showChat.value) {
      unreadChat.value += n - o
    }
  }
)

function toggleChat() {
  showChat.value = !showChat.value
  if (showChat.value) {
    showSettings.value = false
    unreadChat.value = 0
  }
}

function handleShellInput({ index, pressed }) {
  guestClient?.sendInput(index, pressed)
}

// Soporte de teclado PC para Jugador 2 (Flechas/WASD + Z/X/A/S + Enter=Start + Shift=Coin/Select)
const KEY_MAP = {
  ArrowUp: 4,
  KeyW: 4,
  ArrowDown: 5,
  KeyS: 5,
  ArrowLeft: 6,
  KeyA: 6,
  ArrowRight: 7,
  KeyD: 7,
  KeyZ: 0,      // B
  KeyK: 0,
  KeyX: 8,      // A
  KeyJ: 8,
  KeyC: 1,      // Y
  KeyV: 9,      // X
  KeyQ: 10,     // L
  KeyE: 11,     // R
  ShiftRight: 2,
  ShiftLeft: 2, // Select / Coin
  Enter: 3,     // Start
}

function onKeyDown(e) {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
  const idx = KEY_MAP[e.code]
  if (idx !== undefined && !e.repeat) {
    e.preventDefault()
    guestClient?.sendInput(idx, true)
  }
}

function onKeyUp(e) {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
  const idx = KEY_MAP[e.code]
  if (idx !== undefined) {
    e.preventDefault()
    guestClient?.sendInput(idx, false)
  }
}

async function switchMode(nextMode) {
  if (!guestClient) return
  viewMode.value = nextMode
  if (nextMode === 'lite') {
    await guestClient.switchToLiteMode()
  } else {
    liteImgUrl.value = ''
    await guestClient.connectWebRTC()
  }
}

async function reconnect() {
  if (!guestClient) return
  if (viewMode.value === 'lite') {
    await guestClient.switchToLiteMode()
  } else {
    await guestClient.connectWebRTC()
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    containerRef.value?.requestFullscreen?.()
  } else {
    document.exitFullscreen?.()
  }
}

onMounted(async () => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)

  fallbackTimer = setTimeout(() => {
    if (connState.value === 'connecting') {
      showFallbackBtn.value = true
    }
  }, 5500)

  guestClient = createRemotePlayGuest({
    roomId: props.room.id,
    guestUser: { uid: auth.uid, displayName: auth.displayName },
    onVideoStream: (stream) => {
      if (videoRef.value) {
        videoRef.value.srcObject = stream
        videoRef.value.play().catch(() => {})
      }
    },
    onLiteFrame: (img) => {
      liteImgUrl.value = img
    },
    onStatusChange: (st, detail) => {
      connState.value = st
      connText.value = detail
      if (st === 'fallback-suggested') showFallbackBtn.value = true
    },
  })

  await guestClient.connectWebRTC()
})

onUnmounted(() => {
  clearTimeout(fallbackTimer)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  if (guestClient) guestClient.stop()
})
</script>

<template>
  <div ref="containerRef" class="fixed inset-0 z-50 flex flex-col bg-black">
    <!-- Barra superior ultra delgada (36px) -->
    <header
      v-if="!hudCollapsed"
      class="relative z-30 flex h-9 items-center justify-between gap-1.5 border-b border-zinc-800/80 bg-zinc-950/95 px-2 sm:px-3"
    >
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="rounded bg-fuchsia-600 px-1.5 py-0.5 text-[10px] font-black text-white shrink-0">
          P2
        </span>
        <h2 class="truncate text-xs font-bold text-white">{{ room.gameTitle }}</h2>
        <span class="hidden sm:inline rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.2 font-mono text-[10px] text-cyan-300 shrink-0">
          {{ room.code }}
        </span>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <button
          @click="switchMode(viewMode === 'webrtc' ? 'lite' : 'webrtc')"
          class="flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] font-bold text-amber-300 hover:border-amber-400 cursor-pointer"
          title="Cambiar entre 2P Directo HD y Modo Ligero para 4G/5G"
        >
          <Zap class="h-3.5 w-3.5" />
          <span class="hidden sm:inline">{{ viewMode === 'webrtc' ? 'Ligero' : 'HD' }}</span>
        </button>

        <button
          @click="reconnect"
          class="rounded-md border border-zinc-800 bg-zinc-900 p-1 text-zinc-300 hover:text-cyan-300 cursor-pointer"
          title="Reconectar video"
        >
          <RefreshCw class="h-3.5 w-3.5" />
        </button>

        <button
          @click="toggleChat"
          :class="[
            'relative flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold cursor-pointer',
            showChat ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-zinc-800 bg-zinc-900 text-zinc-300',
          ]"
        >
          <MessageSquare class="h-3.5 w-3.5" />
          <span class="hidden md:inline">Chat</span>
          <span
            v-if="unreadChat"
            class="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[9px] font-black text-white"
          >
            {{ unreadChat > 9 ? '9+' : unreadChat }}
          </span>
        </button>

        <button
          @click="showSettings = !showSettings; if (showSettings) showChat = false"
          :class="['rounded-md border p-1 cursor-pointer', showSettings ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200' : 'border-zinc-800 bg-zinc-900 text-zinc-200']"
          title="Tamaño de botones"
        >
          <SlidersHorizontal class="h-3.5 w-3.5" />
        </button>

        <button
          @click="toggleFullscreen"
          class="hidden sm:block rounded-md border border-zinc-800 bg-zinc-900 p-1 text-zinc-300 hover:text-white cursor-pointer"
        >
          <Maximize2 class="h-3.5 w-3.5" />
        </button>

        <button
          @click="hudCollapsed = true; showChat = false; showSettings = false"
          class="rounded-md border border-zinc-800 bg-zinc-900 p-1 text-zinc-300 hover:text-cyan-300 cursor-pointer"
        >
          <ChevronUp class="h-3.5 w-3.5" />
        </button>

        <button
          @click="emit('close')"
          class="rounded-md bg-red-600/90 px-2 py-1 text-white hover:bg-red-500 cursor-pointer"
          title="Salir de la partida 2P"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </header>

    <div
      v-else
      class="fixed top-1.5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5"
    >
      <button
        @click="hudCollapsed = false"
        class="flex items-center gap-1 rounded-full border border-white/15 bg-zinc-950/65 px-3 py-0.5 text-[10px] font-bold text-zinc-300 backdrop-blur-md cursor-pointer"
      >
        <ChevronDown class="h-3 w-3" /> Menú P2
      </button>
      <button
        v-if="unreadChat"
        @click="hudCollapsed = false; toggleChat()"
        class="flex items-center gap-1 rounded-full bg-fuchsia-600 px-2.5 py-0.5 text-[10px] font-black text-white cursor-pointer"
      >
        <MessageSquare class="h-3 w-3" /> {{ unreadChat }}
      </button>
    </div>

    <!-- Área de Juego P2 con Carcasa AtlasProyect -->
    <div class="relative flex-1 min-h-0 flex items-center justify-center bg-black overflow-hidden">
      <ConsoleShell
        :game="roomGame"
        :spacing="prefs.buttonSpacing || 'wide'"
        :button-size="prefs.buttonSize || 'comfort'"
        :opacity="Number(prefs.controlsOpacity || 80)"
        :haptics="prefs.haptics !== false"
        :show-controls="showTouchControls"
        @input="handleShellInput"
      >
        <div class="relative flex h-full w-full items-center justify-center bg-black overflow-hidden">
          <video
            v-show="viewMode === 'webrtc'"
            ref="videoRef"
            autoplay
            playsinline
            muted
            class="h-full w-full object-contain"
          ></video>

          <img
            v-if="viewMode === 'lite' && liteImgUrl"
            :src="liteImgUrl"
            alt="Partida 2P en vivo"
            class="h-full w-full object-contain"
          />

          <!-- Overlay mientras espera a que el Host abra el juego o conecte WebRTC -->
          <div
            v-if="connState !== 'connected-webrtc' && !(viewMode === 'lite' && liteImgUrl)"
            class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-zinc-950/90 p-5 text-center backdrop-blur-sm"
          >
            <Gamepad2 class="h-10 w-10 text-fuchsia-400" />
            <div class="flex items-center gap-2 text-xs font-bold text-white">
              <Loader2 class="h-4 w-4 text-cyan-400 animate-spin" />
              {{
                room.status !== 'playing'
                  ? `Esperando a que ${room.hostName} inicie el juego...`
                  : connText
              }}
            </div>
            <p class="max-w-xs text-[11px] text-zinc-400">
              {{
                room.status !== 'playing'
                  ? 'Apenas el Host pulse "Iniciar Partida 2P", la pantalla aparecerá aquí sola y tus botones estarán activos.'
                  : 'Tus botones ya están vinculados al puerto de Jugador 2.'
              }}
            </p>
            <button
              v-if="showFallbackBtn && viewMode === 'webrtc' && room.status === 'playing'"
              @click="switchMode('lite')"
              class="mt-1 flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-zinc-950 hover:bg-amber-300 cursor-pointer"
            >
              <Zap class="h-3.5 w-3.5" /> Activar Modo Ligero (4G/5G)
            </button>
          </div>

          <!-- Etiqueta discreta de ayuda para Arcade -->
          <span
            v-if="connState === 'connected-webrtc' || (viewMode === 'lite' && liteImgUrl)"
            class="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-black/65 border border-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300 backdrop-blur"
          >
            {{ isArcadeGame ? 'Eres Jugador 2 · Pulsa COIN y START para entrar' : `${systemLabel} · Jugador 2 conectado` }}
          </span>
        </div>
      </ConsoleShell>

      <!-- Panel flotante de Chat de Sala -->
      <aside
        v-if="showChat"
        class="absolute top-2 right-2 bottom-2 z-30 flex w-80 max-w-[92vw] flex-col rounded-2xl border border-zinc-800 bg-zinc-950/95 p-3.5 backdrop-blur-xl shadow-2xl"
      >
        <div class="flex items-center justify-between border-b border-zinc-800 pb-2 mb-2.5 shrink-0">
          <h3 class="text-xs font-bold text-white flex items-center gap-1.5">
            <Users class="h-4 w-4 text-fuchsia-400" /> Chat Sala {{ room.code }}
          </h3>
          <button @click="showChat = false" class="text-zinc-400 hover:text-white cursor-pointer">
            <X class="h-4 w-4" />
          </button>
        </div>
        <ChatPanel
          :messages="lobby.activeRoomMessages"
          placeholder="Habla con Jugador 1..."
          @send="lobby.sendChatMessage"
        />
      </aside>

      <!-- Ajustes rápidos de botones para P2 -->
      <aside
        v-if="showSettings"
        class="absolute top-2 right-2 bottom-2 z-30 w-76 max-w-[90vw] overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950/95 p-4 backdrop-blur-xl shadow-2xl space-y-4"
      >
        <div class="flex items-center justify-between border-b border-zinc-800 pb-2">
          <h3 class="text-sm font-bold text-white">Controles P2</h3>
          <button @click="showSettings = false" class="text-zinc-400 hover:text-white cursor-pointer">
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="space-y-2">
          <span class="block text-xs font-bold text-zinc-400">Tamaño de botones</span>
          <div class="grid grid-cols-3 gap-1">
            <button
              v-for="sz in [{ id: 'compact', label: 'Compacto' }, { id: 'comfort', label: 'Cómodo' }, { id: 'large', label: 'Grande' }]"
              :key="sz.id"
              @click="library.updateEmuPrefs({ buttonSize: sz.id })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', (prefs.buttonSize || 'comfort') === sz.id ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
            >
              {{ sz.label }}
            </button>
          </div>
        </div>

        <div class="space-y-2">
          <span class="block text-xs font-bold text-zinc-400">Separación A / B</span>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              @click="library.updateEmuPrefs({ buttonSpacing: 'normal' })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', prefs.buttonSpacing === 'normal' ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
            >
              Normal
            </button>
            <button
              @click="library.updateEmuPrefs({ buttonSpacing: 'wide' })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', prefs.buttonSpacing !== 'normal' ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
            >
              Amplia
            </button>
          </div>
        </div>

        <div class="space-y-2">
          <span class="block text-xs font-bold text-zinc-400">Opacidad horizontal</span>
          <div class="grid grid-cols-3 gap-1">
            <button
              v-for="op in [45, 80, 100]"
              :key="op"
              @click="library.updateEmuPrefs({ controlsOpacity: op })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', Number(prefs.controlsOpacity || 80) === op ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
            >
              {{ op }}%
            </button>
          </div>
        </div>

        <p class="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5 text-[11px] text-zinc-400 leading-relaxed">
          <strong>En PC:</strong> Usa Flechas o WASD para moverte, <code>Z/X/C/V</code> para botones, <code>Shift</code> para Coin/Select y <code>Enter</code> para Start.
        </p>
      </aside>
    </div>
  </div>
</template>
