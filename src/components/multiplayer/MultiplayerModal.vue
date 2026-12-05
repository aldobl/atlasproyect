<script setup>
import { ref, computed, onMounted } from 'vue'
import {
  X,
  Users,
  Plus,
  Play,
  Copy,
  Check,
  Gamepad2,
  LogOut,
  Radio,
  MessageSquare,
  Eye,
  Globe,
  Loader2,
  CheckCircle2,
  Trash2,
} from 'lucide-vue-next'
import { useLobbyStore } from '../../stores/lobbyStore'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'
import { useStreamStore } from '../../stores/streamStore'
import { isMultiplayerCompatible, SYSTEMS } from '../../services/coreMapper'
import ChatPanel from '../chat/ChatPanel.vue'

const emit = defineEmits(['close'])
const lobby = useLobbyStore()
const library = useLibraryStore()
const auth = useAuthStore()
const streamStore = useStreamStore()

const activeTab = ref(lobby.activeRoom ? 'active' : 'rooms')
const selectedGameId = ref('')
const roomName = ref('')
const joinCodeInput = ref(lobby.pendingJoinCode || '')
const copiedCode = ref('')
const busy = ref(false)
const errMsg = ref('')

const multiplayerGames = computed(() =>
  library.games.filter((g) => isMultiplayerCompatible(g))
)

const activeRoomPlayers = computed(() => {
  const map = lobby.activeRoom?.players || {}
  return Object.values(map).filter(Boolean)
})

const isNetplayActive = computed(() => lobby.activeRoomMode === 'netplay')

onMounted(() => {
  if (lobby.effectiveMultiplayerMode === 'netplay' && lobby.effectiveNetplayUrl) {
    lobby.wakeNetplayServer(false)
  }
})

async function handleCreateRoom() {
  const game = multiplayerGames.value.find((g) => g.id === selectedGameId.value)
  if (!game) {
    errMsg.value = 'Elige un juego compatible con 2 jugadores.'
    return
  }
  busy.value = true
  errMsg.value = ''
  try {
    await lobby.createRoom(game, roomName.value)
    roomName.value = ''
    activeTab.value = 'active'
  } catch (err) {
    errMsg.value = err.message
  } finally {
    busy.value = false
  }
}

async function handleJoinRoom(room, autoEnterPlay = false) {
  busy.value = true
  errMsg.value = ''
  try {
    await lobby.joinRoom(room)
    const mode = room.mode === 'direct' ? 'direct' : lobby.effectiveMultiplayerMode
    if (autoEnterPlay && room.hostUid !== auth.uid && room.status === 'playing') {
      if (mode === 'direct') {
        lobby.enterRemoteP2Play()
        emit('close')
        return
      }
      const game = library.games.find((g) => g.id === room.gameId)
      if (game) {
        emit('close')
        library.launchGame(game)
        return
      }
    }
    activeTab.value = 'active'
  } catch (err) {
    errMsg.value = err.message
  } finally {
    busy.value = false
  }
}

async function handleJoinByCode() {
  if (!joinCodeInput.value.trim()) return
  busy.value = true
  errMsg.value = ''
  try {
    await lobby.joinRoomByCode(joinCodeInput.value)
    joinCodeInput.value = ''
    activeTab.value = 'active'
  } catch (err) {
    errMsg.value = err.message
  } finally {
    busy.value = false
  }
}

async function launchActiveRoomGame() {
  const room = lobby.activeRoom
  if (!room) return

  // Modo Directo (cuando el Admin activó 2P Directo): P2 entra al visor remoto sin bajar ROM
  if (!isNetplayActive.value && !lobby.isHostOfActiveRoom) {
    lobby.enterRemoteP2Play()
    emit('close')
    return
  }

  // Modo Render Netplay (para P1 y P2) o Host de Modo Directo: lanza el emulador local
  const game = library.games.find((g) => g.id === room.gameId)
  if (!game) {
    errMsg.value = 'No se encontró este juego en tus bóvedas activas.'
    return
  }
  if (isNetplayActive.value) {
    lobby.wakeNetplayServer(false)
  }
  if (lobby.isHostOfActiveRoom) {
    await lobby.markActiveRoomPlaying()
  }
  emit('close')
  library.launchGame(game)
}

function watchLiveStream(hostUid) {
  emit('close')
  streamStore.openSpectator(hostUid)
}

async function copyInvite(code) {
  const link = lobby.getRoomInviteLink(code)
  await navigator.clipboard.writeText(link)
  copiedCode.value = code
  setTimeout(() => (copiedCode.value = ''), 2000)
}

async function handleCloseListedRoom(room) {
  errMsg.value = ''
  try {
    await lobby.closeRoom(room)
  } catch (err) {
    errMsg.value = err.message
  }
}

async function leaveRoom() {
  await lobby.leaveActiveRoom()
  activeTab.value = 'rooms'
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5 shadow-2xl space-y-4">
      <!-- Encabezado limpio sin opciones técnicas -->
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3 shrink-0">
        <div>
          <h2 class="text-lg font-bold text-white flex items-center gap-2">
            <Users class="h-5 w-5 text-fuchsia-400" />
            Salón Social · 2P, En Vivo y Chat
          </h2>
          <p class="text-[11px] text-zinc-400 flex items-center gap-1.5">
            <span>Crea o únete a una sala para jugar con amigos.</span>
            <span
              v-if="lobby.effectiveMultiplayerMode === 'netplay' && lobby.netplayWakeState === 'waking'"
              class="inline-flex items-center gap-1 text-amber-300 font-semibold"
            >
              <Loader2 class="h-3 w-3 animate-spin" /> Preparando servidor...
            </span>
            <span
              v-else-if="lobby.effectiveMultiplayerMode === 'netplay' && lobby.netplayWakeState === 'ready'"
              class="inline-flex items-center gap-1 text-emerald-400 font-semibold"
            >
              <CheckCircle2 class="h-3 w-3" /> Servidor listo
            </span>
          </p>
        </div>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Pestañas -->
      <div class="grid grid-cols-5 gap-1 rounded-xl bg-zinc-900 p-1 text-[11px] sm:text-xs shrink-0">
        <button
          @click="activeTab = 'rooms'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'rooms' ? 'bg-fuchsia-500 text-white' : 'text-zinc-400 hover:text-white']"
        >
          <Users class="h-3.5 w-3.5 hidden sm:inline" /> Salas ({{ lobby.rooms.length }})
        </button>
        <button
          @click="activeTab = 'create'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'create' ? 'bg-fuchsia-500 text-white' : 'text-zinc-400 hover:text-white']"
        >
          <Plus class="h-3.5 w-3.5 hidden sm:inline" /> Crear
        </button>
        <button
          @click="activeTab = 'active'"
          :disabled="!lobby.activeRoom"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer disabled:opacity-35', activeTab === 'active' ? 'bg-cyan-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Mi Sala
        </button>
        <button
          @click="activeTab = 'live'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'live' ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white']"
        >
          <Radio class="h-3.5 w-3.5 hidden sm:inline" /> En Vivo ({{ streamStore.liveStreams.length }})
        </button>
        <button
          @click="activeTab = 'chat'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'chat' ? 'bg-cyan-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          <MessageSquare class="h-3.5 w-3.5 hidden sm:inline" /> Chat
        </button>
      </div>

      <!-- Contenido -->
      <div class="flex-1 min-h-0 overflow-y-auto space-y-4 pr-0.5">
        <!-- TAB 1: SALAS ACTIVAS -->
        <div v-if="activeTab === 'rooms'" class="space-y-4">
          <form @submit.prevent="handleJoinByCode" class="flex gap-2">
            <input
              v-model="joinCodeInput"
              type="text"
              placeholder="Código de sala (ej: AT-4K9Z)"
              class="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-mono uppercase text-white placeholder-zinc-500 focus:border-fuchsia-400 focus:outline-none"
            />
            <button
              type="submit"
              :disabled="busy"
              class="rounded-xl bg-fuchsia-600 px-4 py-2 text-xs font-bold text-white hover:bg-fuchsia-500 disabled:opacity-50 cursor-pointer"
            >
              Unirme
            </button>
          </form>

          <div v-if="!lobby.rooms.length" class="rounded-2xl border border-dashed border-zinc-800 p-7 text-center space-y-2">
            <Gamepad2 class="mx-auto h-9 w-9 text-zinc-600" />
            <p class="text-sm font-bold text-zinc-300">No hay salas 2P abiertas ahora</p>
            <p class="text-xs text-zinc-500">Crea una sala en "Crear" y comparte el código o el link con tu amigo.</p>
          </div>

          <div v-else class="space-y-2.5">
            <div
              v-for="room in lobby.rooms"
              :key="room.id"
              class="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-14 w-11 shrink-0 overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950 flex items-center justify-center">
                  <img v-if="room.gameCover" :src="room.gameCover" :alt="room.gameTitle" class="h-full w-full object-cover" />
                  <Gamepad2 v-else class="h-5 w-5 text-cyan-400" />
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="rounded bg-fuchsia-500/20 border border-fuchsia-500/40 px-1.5 py-0.2 font-mono text-[10px] font-bold text-fuchsia-300">
                      {{ room.code }}
                    </span>
                    <span
                      v-if="room.status === 'playing'"
                      class="rounded bg-emerald-500/20 px-1.5 py-0.2 text-[10px] font-bold text-emerald-300"
                    >
                      En partida
                    </span>
                    <span
                      v-if="room.hostOnline === false"
                      class="rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-300"
                    >
                      Host reconectando...
                    </span>
                  </div>
                  <p class="truncate text-sm font-bold text-white mt-0.5">{{ room.gameTitle }}</p>
                  <p class="truncate text-[11px] text-zinc-400">
                    Host: {{ room.hostName }} · {{ Object.keys(room.players || {}).length }}/{{ room.maxPlayers || 2 }} jugadores
                  </p>
                </div>
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                <button
                  @click="handleJoinRoom(room, true)"
                  class="rounded-xl bg-cyan-400 px-3.5 py-2 text-xs font-black text-zinc-950 hover:bg-cyan-300 cursor-pointer"
                >
                  {{ room.hostUid === auth.uid ? 'Volver' : room.status === 'playing' ? 'Jugar 2P' : 'Entrar' }}
                </button>
                <button
                  v-if="lobby.canCloseRoom(room)"
                  @click="handleCloseListedRoom(room)"
                  class="rounded-xl border border-red-500/40 bg-red-500/15 p-2 text-red-300 hover:bg-red-500/30 cursor-pointer"
                  title="Cerrar esta sala definitivamente"
                >
                  <Trash2 class="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- TAB 2: CREAR SALA (simple y limpio, sin menús de modo para usuarios) -->
        <form v-if="activeTab === 'create'" @submit.prevent="handleCreateRoom" class="space-y-4">
          <div>
            <label class="block text-xs font-semibold text-zinc-400 mb-1">Juego para 2 Jugadores</label>
            <select
              v-model="selectedGameId"
              required
              class="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white focus:border-fuchsia-400 focus:outline-none"
            >
              <option value="" disabled>Seleccionar juego (Arcade, SNES, NES, Sega, GBA)...</option>
              <option v-for="g in multiplayerGames" :key="g.id" :value="g.id">
                [{{ g.system.toUpperCase() }}] {{ g.title }}
              </option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-semibold text-zinc-400 mb-1">Nombre de la sala (opcional)</label>
            <input
              v-model="roomName"
              type="text"
              maxlength="40"
              :placeholder="`Sala de ${auth.displayName}`"
              class="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-fuchsia-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            :disabled="busy || !multiplayerGames.length"
            class="w-full rounded-xl bg-gradient-to-r from-fuchsia-500 to-cyan-400 py-3 text-sm font-black text-zinc-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {{ busy ? 'Creando sala...' : 'Crear Sala 2P' }}
          </button>
        </form>

        <!-- TAB 3: MI SALA ACTIVA -->
        <div v-if="activeTab === 'active' && lobby.activeRoom" class="space-y-3.5">
          <div class="rounded-2xl border border-fuchsia-500/40 bg-fuchsia-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="rounded-md bg-fuchsia-500 px-2 py-0.5 font-mono text-xs font-black text-white">
                  {{ lobby.activeRoom.code }}
                </span>
                <span class="text-xs font-bold text-fuchsia-200">{{ lobby.activeRoom.name }}</span>
              </div>
              <h3 class="text-base sm:text-lg font-black text-white mt-1">{{ lobby.activeRoom.gameTitle }}</h3>
              <p class="text-[11px] text-emerald-300 mt-0.5 font-semibold flex items-center gap-1">
                <Globe v-if="isNetplayActive" class="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                <span>
                  {{
                    isNetplayActive
                      ? lobby.adminAutoNetplay
                        ? lobby.isHostOfActiveRoom
                          ? 'Auto-conexión lista: al pulsar Jugar 2P tu sala se crea sola en Render.'
                          : `Auto-conexión lista: al pulsar Jugar 2P te unirás solo a ${lobby.activeRoom.hostName}.`
                        : lobby.isHostOfActiveRoom
                          ? 'Al entrar, toca "Conectar 2P" arriba para abrir tu sala.'
                          : `Al entrar, toca "Conectar 2P" arriba y únete a ${lobby.activeRoom.hostName}.`
                      : lobby.isHostOfActiveRoom
                        ? 'Eres P1 (Host) · Tu amigo se conectará directo a tu pantalla.'
                        : 'Entra directo como Jugador 2 con tus controles listos.'
                  }}
                </span>
              </p>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <button
                @click="copyInvite(lobby.activeRoom.code)"
                class="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-cyan-300 hover:bg-zinc-800 cursor-pointer"
              >
                <Check v-if="copiedCode === lobby.activeRoom.code" class="h-3.5 w-3.5 text-emerald-400" />
                <Copy v-else class="h-3.5 w-3.5" />
                {{ copiedCode === lobby.activeRoom.code ? 'Copiado' : 'Invitar' }}
              </button>
              <button
                @click="launchActiveRoomGame"
                class="flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-black text-zinc-950 hover:bg-cyan-300 cursor-pointer"
              >
                <Play class="h-4 w-4 fill-current" />
                {{ lobby.isHostOfActiveRoom ? 'Jugar 2P' : isNetplayActive ? 'Jugar 2P' : 'Entrar como P2' }}
              </button>
            </div>
          </div>

          <!-- Jugadores en sala -->
          <div class="flex flex-wrap items-center gap-2">
            <div
              v-for="pl in activeRoomPlayers"
              :key="pl.uid"
              class="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs"
            >
              <span :class="['h-2 w-2 rounded-full', pl.online === false ? 'bg-amber-400' : 'bg-emerald-400']"></span>
              <span class="font-bold text-white">{{ pl.displayName }}</span>
              <span class="text-[10px] text-zinc-400 uppercase">{{ pl.role === 'host' ? 'P1 Host' : 'P2' }}</span>
            </div>
          </div>

          <!-- Chat de Sala -->
          <div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
            <ChatPanel
              :messages="lobby.activeRoomMessages"
              :compact="true"
              placeholder="Escribe a tu compañero de sala..."
              empty-text="Coordina aquí antes o durante la partida."
              @send="lobby.sendChatMessage"
            />
          </div>

          <button
            @click="leaveRoom"
            class="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 cursor-pointer"
          >
            <LogOut class="h-3.5 w-3.5" />
            {{ lobby.canCloseRoom(lobby.activeRoom) ? 'Cerrar Sala 2P definitivamente' : 'Salir de la Sala' }}
          </button>
        </div>

        <!-- TAB 4: TRANSMISIONES EN VIVO -->
        <div v-if="activeTab === 'live'" class="space-y-3">
          <p class="text-xs text-zinc-400">
            Mira la partida de otro jugador en tiempo real. Para transmitir tu propia partida, abre cualquier juego y toca <strong>Transmitir</strong> arriba.
          </p>

          <div v-if="!streamStore.liveStreams.length" class="rounded-2xl border border-dashed border-zinc-800 p-7 text-center space-y-2">
            <Radio class="mx-auto h-9 w-9 text-zinc-600" />
            <p class="text-sm font-bold text-zinc-300">Nadie está transmitiendo ahora</p>
            <p class="text-xs text-zinc-500">Cuando alguien active "Transmitir" en su juego, aparecerá aquí.</p>
          </div>

          <div v-else class="space-y-2.5">
            <div
              v-for="st in streamStore.liveStreams"
              :key="st.hostUid"
              class="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/5 p-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="relative h-14 w-11 shrink-0 overflow-hidden rounded-lg border border-rose-500/40 bg-zinc-950 flex items-center justify-center">
                  <img v-if="st.gameCover" :src="st.gameCover" :alt="st.gameTitle" class="h-full w-full object-cover" />
                  <Gamepad2 v-else class="h-5 w-5 text-rose-400" />
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="inline-flex items-center gap-1 rounded bg-rose-600 px-1.5 py-0.2 text-[9px] font-black uppercase text-white">
                      LIVE
                    </span>
                    <span class="text-[11px] font-bold text-cyan-300 truncate">{{ st.hostName }}</span>
                  </div>
                  <p class="truncate text-sm font-bold text-white mt-0.5">{{ st.gameTitle }}</p>
                  <p class="text-[11px] text-zinc-400 flex items-center gap-1">
                    <Eye class="h-3 w-3 text-rose-400" /> {{ Object.keys(st.viewers || {}).length }} viendo · {{ SYSTEMS[st.system]?.label || st.system }}
                  </p>
                </div>
              </div>

              <button
                v-if="st.hostUid !== auth.uid"
                @click="watchLiveStream(st.hostUid)"
                class="shrink-0 flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-500 cursor-pointer"
              >
                <Eye class="h-3.5 w-3.5" /> Ver en Vivo
              </button>
              <span v-else class="text-[11px] font-bold text-rose-300 px-2">Tu transmisión</span>
            </div>
          </div>
        </div>

        <!-- TAB 5: CHAT GENERAL -->
        <div v-if="activeTab === 'chat'" class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
          <ChatPanel
            :messages="lobby.generalMessages"
            placeholder="Habla con todos en AtlasProyect..."
            empty-text="Chat general del salón. ¡Organiza una partida 2P o invita a ver tu stream!"
            :quick-replies="['¿Quién para un 2P? 🕹️', 'Abro sala de Cadillacs', '¡Miren mi stream en vivo!', 'Hola a todos 👋']"
            @send="lobby.sendGeneralMessage"
          />
        </div>
      </div>

      <p v-if="errMsg" class="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300 shrink-0">
        {{ errMsg }}
      </p>
    </div>
  </div>
</template>
