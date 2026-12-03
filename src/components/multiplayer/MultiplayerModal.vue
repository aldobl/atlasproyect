<script setup>
import { ref, computed } from 'vue'
import {
  X,
  Users,
  Plus,
  Play,
  Copy,
  Check,
  Send,
  Globe,
  Gamepad2,
  LogOut,
  AlertTriangle,
  Radio,
} from 'lucide-vue-next'
import { useLobbyStore } from '../../stores/lobbyStore'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'
import { isMultiplayerCompatible, SYSTEMS } from '../../services/coreMapper'

const emit = defineEmits(['close'])
const lobby = useLobbyStore()
const library = useLibraryStore()
const auth = useAuthStore()

const activeTab = ref(lobby.activeRoom ? 'active' : 'rooms') // 'rooms' | 'create' | 'active'
const selectedGameId = ref('')
const roomName = ref('')
const joinCodeInput = ref(lobby.pendingJoinCode || '')
const chatInput = ref('')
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

async function handleJoinRoom(room) {
  busy.value = true
  errMsg.value = ''
  try {
    await lobby.joinRoom(room)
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

function launchActiveRoomGame() {
  const room = lobby.activeRoom
  if (!room) return
  const game = library.games.find((g) => g.id === room.gameId)
  if (!game) {
    errMsg.value = 'No se encontró este juego en tus bóvedas activas.'
    return
  }
  emit('close')
  library.launchGame(game)
}

async function copyInvite(code) {
  const link = lobby.getRoomInviteLink(code)
  await navigator.clipboard.writeText(link)
  copiedCode.value = code
  setTimeout(() => (copiedCode.value = ''), 2000)
}

async function sendChat() {
  if (!chatInput.value.trim()) return
  await lobby.sendChatMessage(chatInput.value)
  chatInput.value = ''
}

async function leaveRoom() {
  await lobby.leaveActiveRoom()
  activeTab.value = 'rooms'
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl max-h-[92vh] overflow-y-auto space-y-5">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div>
          <h2 class="text-lg font-bold text-white flex items-center gap-2">
            <Users class="h-5 w-5 text-fuchsia-400" />
            Salas Multijugador 2P Online
          </h2>
          <p class="text-[11px] text-zinc-400">
            Crea una sala con amigos, comparte el código y lancen la partida sincronizada.
          </p>
        </div>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Aviso si aún no hay servidor WebRTC Netplay configurado -->
      <div
        v-if="!lobby.effectiveNetplayUrl"
        class="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
      >
        <AlertTriangle class="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
        <div class="space-y-1">
          <p class="font-bold text-amber-300">Falta conectar el servidor WebRTC de Netplay</p>
          <p class="text-[11px] leading-relaxed">
            Las salas y el chat funcionan vía Firebase, y para sincronizar controles 2P en vivo el Admin debe pegar la URL del servidor Netplay en <strong>Admin → Fuentes → Servidor Netplay 2P</strong> (se despliega gratis en 2 minutos en Render/Railway).
          </p>
        </div>
      </div>

      <!-- Pestañas -->
      <div class="grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-900 p-1 text-xs">
        <button
          @click="activeTab = 'rooms'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'rooms' ? 'bg-fuchsia-500 text-white' : 'text-zinc-400 hover:text-white']"
        >
          <Radio class="h-3.5 w-3.5" /> Salas ({{ lobby.rooms.length }})
        </button>
        <button
          @click="activeTab = 'create'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer flex items-center justify-center gap-1', activeTab === 'create' ? 'bg-fuchsia-500 text-white' : 'text-zinc-400 hover:text-white']"
        >
          <Plus class="h-3.5 w-3.5" /> Crear Sala
        </button>
        <button
          @click="activeTab = 'active'"
          :disabled="!lobby.activeRoom"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer disabled:opacity-40', activeTab === 'active' ? 'bg-cyan-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Mi Sala {{ lobby.activeRoom ? `(${lobby.activeRoom.code})` : '' }}
        </button>
      </div>

      <!-- TAB 1: SALAS ACTIVAS + UNIRSE POR CÓDIGO -->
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
          <p class="text-xs text-zinc-500">Crea una sala en la pestaña "Crear Sala" e invita a un amigo.</p>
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
                <div class="flex items-center gap-1.5">
                  <span class="rounded bg-fuchsia-500/20 border border-fuchsia-500/40 px-1.5 py-0.2 font-mono text-[10px] font-bold text-fuchsia-300">
                    {{ room.code }}
                  </span>
                  <span class="text-[10px] uppercase text-zinc-400">{{ SYSTEMS[room.system]?.label || room.system }}</span>
                </div>
                <p class="truncate text-sm font-bold text-white mt-0.5">{{ room.gameTitle }}</p>
                <p class="truncate text-[11px] text-zinc-400">
                  Host: {{ room.hostName }} · {{ Object.keys(room.players || {}).length }}/{{ room.maxPlayers || 2 }} jugadores
                </p>
              </div>
            </div>

            <button
              @click="handleJoinRoom(room)"
              class="shrink-0 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-black text-zinc-950 hover:bg-cyan-300 cursor-pointer"
            >
              Entrar
            </button>
          </div>
        </div>
      </div>

      <!-- TAB 2: CREAR SALA -->
      <form v-if="activeTab === 'create'" @submit.prevent="handleCreateRoom" class="space-y-4">
        <div>
          <label class="block text-xs font-semibold text-zinc-400 mb-1">Elige un juego compatible con 2P Online</label>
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
          {{ busy ? 'Creando sala...' : 'Crear Sala 2P y Obtener Código' }}
        </button>
      </form>

      <!-- TAB 3: MI SALA ACTIVA + CHAT + BOTÓN LANZAR JUEGO -->
      <div v-if="activeTab === 'active' && lobby.activeRoom" class="space-y-4">
        <div class="rounded-2xl border border-fuchsia-500/40 bg-fuchsia-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="rounded-md bg-fuchsia-500 px-2 py-0.5 font-mono text-xs font-black text-white">
                {{ lobby.activeRoom.code }}
              </span>
              <span class="text-xs font-bold text-fuchsia-200">{{ lobby.activeRoom.name }}</span>
            </div>
            <h3 class="text-lg font-black text-white mt-1">{{ lobby.activeRoom.gameTitle }}</h3>
            <p class="text-[11px] text-zinc-300 flex items-center gap-1.5 mt-0.5">
              <Globe class="h-3.5 w-3.5 text-cyan-400" />
              {{ lobby.effectiveNetplayUrl ? 'Servidor Netplay listo' : 'Modo sala / sin servidor WebRTC configurado' }}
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
              <Play class="h-4 w-4 fill-current" /> Lanzar 2P
            </button>
          </div>
        </div>

        <!-- Jugadores en sala -->
        <div class="space-y-1.5">
          <p class="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Jugadores en Sala ({{ activeRoomPlayers.length }}/2)
          </p>
          <div class="flex flex-wrap gap-2">
            <div
              v-for="pl in activeRoomPlayers"
              :key="pl.uid"
              class="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs"
            >
              <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
              <span class="font-bold text-white">{{ pl.displayName }}</span>
              <span class="text-[10px] text-zinc-400 uppercase">{{ pl.role === 'host' ? 'P1 Host' : 'P2' }}</span>
            </div>
          </div>
        </div>

        <!-- Mini chat de coordinación -->
        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 space-y-2">
          <div class="max-h-36 overflow-y-auto space-y-1.5 pr-1">
            <p v-if="!lobby.activeRoomMessages.length" class="text-[11px] text-zinc-500 text-center py-3">
              Coordina aquí con tu amigo antes de pulsar "Lanzar 2P".
            </p>
            <div
              v-for="(m, i) in lobby.activeRoomMessages"
              :key="i"
              class="text-xs leading-relaxed"
            >
              <span class="font-bold text-cyan-300">{{ m.sender }}:</span>
              <span class="text-zinc-200 ml-1">{{ m.text }}</span>
            </div>
          </div>
          <form @submit.prevent="sendChat" class="flex gap-2">
            <input
              v-model="chatInput"
              type="text"
              placeholder="Escribe un mensaje..."
              class="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
            />
            <button type="submit" class="rounded-lg bg-zinc-800 px-3 py-1.5 text-cyan-300 hover:bg-zinc-700 cursor-pointer">
              <Send class="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        <button
          @click="leaveRoom"
          class="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 cursor-pointer"
        >
          <LogOut class="h-3.5 w-3.5" />
          {{ lobby.isHostOfActiveRoom ? 'Cerrar Sala 2P' : 'Salir de la Sala' }}
        </button>
      </div>

      <p v-if="errMsg" class="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
        {{ errMsg }}
      </p>
    </div>
  </div>
</template>
