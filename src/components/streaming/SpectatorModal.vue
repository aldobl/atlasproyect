<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue'
import {
  X,
  Radio,
  Maximize2,
  Zap,
  Loader2,
  Eye,
  MessageSquare,
  Gamepad2,
} from 'lucide-vue-next'
import { useAuthStore } from '../../stores/authStore'
import { useStreamStore } from '../../stores/streamStore'
import { createSpectatorClient } from '../../services/streamService'
import { subscribeStreamChat } from '../../services/firebaseService'
import { SYSTEMS } from '../../services/coreMapper'
import ChatPanel from '../chat/ChatPanel.vue'

const props = defineProps({
  stream: { type: Object, required: true },
})
const emit = defineEmits(['close'])

const auth = useAuthStore()
const streamStore = useStreamStore()

const videoRef = ref(null)
const stageRef = ref(null)
const liteImgUrl = ref('')
const viewMode = ref('webrtc') // 'webrtc' | 'lite'
const statusState = ref('connecting')
const statusText = ref('Conectando con la transmisión...')
const showFallbackBtn = ref(false)
const messages = ref([])

let client = null
let unsubChat = null
let fallbackTimer = null

const viewerCount = computed(() => Object.keys(props.stream?.viewers || {}).length)

async function switchMode(nextMode) {
  if (!client) return
  viewMode.value = nextMode
  if (nextMode === 'lite') {
    await client.switchToLiteMode()
  } else {
    liteImgUrl.value = ''
    await client.startWebRTC()
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    stageRef.value?.requestFullscreen?.()
  } else {
    document.exitFullscreen?.()
  }
}

async function handleSendChat(text) {
  await streamStore.sendStreamMessage(props.stream.hostUid, text)
}

onMounted(async () => {
  unsubChat = subscribeStreamChat(props.stream.hostUid, (list) => {
    messages.value = list
  })

  fallbackTimer = setTimeout(() => {
    if (statusState.value === 'connecting') {
      showFallbackBtn.value = true
    }
  }, 5500)

  client = createSpectatorClient({
    hostUid: props.stream.hostUid,
    viewerUser: { uid: auth.uid, displayName: auth.displayName },
    onStream: (mediaStream) => {
      if (videoRef.value) {
        videoRef.value.srcObject = mediaStream
        videoRef.value.play().catch(() => {})
      }
    },
    onLiteFrame: (imgUrl) => {
      liteImgUrl.value = imgUrl
    },
    onStatusChange: (st, detail) => {
      statusState.value = st
      statusText.value = detail
      if (st === 'fallback-suggested') showFallbackBtn.value = true
    },
  })

  await client.startWebRTC()
})

onUnmounted(() => {
  clearTimeout(fallbackTimer)
  if (unsubChat) unsubChat()
  if (client) client.stop()
})
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-2 sm:p-4 backdrop-blur-md"
    @click.self="emit('close')"
  >
    <div class="flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
      <!-- Barra superior de la transmisión -->
      <header class="flex items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950 px-3 sm:px-4 py-2.5 shrink-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shrink-0">
            <Radio class="h-3 w-3 animate-pulse" /> EN VIVO
          </span>
          <div class="min-w-0">
            <h2 class="truncate text-sm font-black text-white">{{ stream.gameTitle }}</h2>
            <p class="truncate text-[11px] text-zinc-400">
              Jugando: <strong class="text-cyan-300">{{ stream.hostName }}</strong> ·
              {{ SYSTEMS[stream.system]?.label || stream.system }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <span class="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] font-bold text-zinc-300">
            <Eye class="h-3.5 w-3.5 text-rose-400" /> {{ Math.max(1, viewerCount) }}
          </span>

          <button
            @click="switchMode(viewMode === 'webrtc' ? 'lite' : 'webrtc')"
            class="flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:border-amber-400 cursor-pointer"
            title="Cambiar entre video P2P HD y Modo Ligero para redes móviles"
          >
            <Zap class="h-3.5 w-3.5" />
            <span class="hidden sm:inline">{{ viewMode === 'webrtc' ? 'Modo Ligero' : 'Video HD' }}</span>
          </button>

          <button
            @click="toggleFullscreen"
            class="hidden sm:block rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:text-white cursor-pointer"
            title="Pantalla completa"
          >
            <Maximize2 class="h-4 w-4" />
          </button>

          <button
            @click="emit('close')"
            class="rounded-lg bg-red-600/90 p-1.5 text-white hover:bg-red-500 cursor-pointer"
          >
            <X class="h-4 w-4" />
          </button>
        </div>
      </header>

      <!-- Cuerpo: Video + Chat en Vivo -->
      <div class="flex flex-1 min-h-0 flex-col lg:flex-row">
        <!-- Escenario del video -->
        <div
          ref="stageRef"
          class="relative flex-1 min-h-[220px] flex items-center justify-center bg-black overflow-hidden"
        >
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
            alt="Transmisión en vivo"
            class="h-full w-full object-contain"
          />

          <!-- Overlay de estado mientras conecta -->
          <div
            v-if="statusState !== 'live-webrtc' && !(viewMode === 'lite' && liteImgUrl)"
            class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950/90 p-6 text-center"
          >
            <Gamepad2 class="h-10 w-10 text-rose-400" />
            <div class="flex items-center gap-2 text-xs font-bold text-white">
              <Loader2 class="h-4 w-4 text-cyan-400 animate-spin" />
              {{ statusText }}
            </div>
            <p class="max-w-xs text-[11px] text-zinc-400">
              Conectando directo al emulador de {{ stream.hostName }} sin pasar video por servidores de pago.
            </p>
            <button
              v-if="showFallbackBtn && viewMode === 'webrtc'"
              @click="switchMode('lite')"
              class="mt-1 flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-zinc-950 hover:bg-amber-300 cursor-pointer"
            >
              <Zap class="h-3.5 w-3.5" /> Cambiar a Modo Ligero (4G/5G)
            </button>
          </div>

          <!-- Etiqueta discreta de modo -->
          <span class="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-mono text-zinc-300 backdrop-blur">
            {{ statusText }}
          </span>
        </div>

        <!-- Panel lateral de Chat de Espectadores -->
        <aside class="flex h-64 lg:h-full w-full lg:w-80 shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-zinc-800 bg-zinc-950 p-3">
          <p class="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-400 shrink-0">
            <MessageSquare class="h-3.5 w-3.5 text-cyan-400" /> Chat de la Transmisión
          </p>
          <ChatPanel
            :messages="messages"
            placeholder="Anima o comenta la jugada..."
            empty-text="Saluda a quien está jugando en vivo."
            :quick-replies="['¡Buena jugada! 🔥', '¡Cuidado atrás! 👀', '¡Épico! 🏆', '¡Vamos! 💪', 'GG']"
            @send="handleSendChat"
          />
        </aside>
      </div>
    </div>
  </div>
</template>
