<script setup>
import { ref, onMounted, watch } from 'vue'
import { Loader2, Radio, Users, Eye, RotateCcw, Trash2 } from 'lucide-vue-next'
import { useLibraryStore } from './stores/libraryStore'
import { useAuthStore } from './stores/authStore'
import { useLobbyStore } from './stores/lobbyStore'
import { useStreamStore } from './stores/streamStore'
import { usePwaStore } from './stores/pwaStore'
import Navbar from './components/layout/Navbar.vue'
import BrandLogo from './components/layout/BrandLogo.vue'
import HeroBanner from './components/catalog/HeroBanner.vue'
import GameCarousel from './components/catalog/GameCarousel.vue'
import GameDetailModal from './components/catalog/GameDetailModal.vue'
import GameEditModal from './components/catalog/GameEditModal.vue'
import ImportModal from './components/source/ImportModal.vue'
import LobbyDrawer from './components/lobby/LobbyDrawer.vue'
import AdminPanelModal from './components/admin/AdminPanelModal.vue'
import AuthModal from './components/auth/AuthModal.vue'
import AccessGateCard from './components/auth/AccessGateCard.vue'
import MultiplayerModal from './components/multiplayer/MultiplayerModal.vue'
import RemotePlayer2View from './components/multiplayer/RemotePlayer2View.vue'
import RankingModal from './components/ranking/RankingModal.vue'
import SpectatorModal from './components/streaming/SpectatorModal.vue'
import FeedbackModal from './components/feedback/FeedbackModal.vue'
import EmulatorPlayer from './components/emulator/EmulatorPlayer.vue'

const library = useLibraryStore()
const auth = useAuthStore()
const lobby = useLobbyStore()
const streamStore = useStreamStore()
const pwa = usePwaStore()

const showImport = ref(false)
const showLobby = ref(false)
const showAdmin = ref(false)
const showAuth = ref(false)
const showMultiplayer = ref(false)
const showRanking = ref(false)
const showFeedback = ref(false)
const feedbackGame = ref(null)
const crtMode = ref(false)

function openFeedback(game = null) {
  feedbackGame.value = game
  showFeedback.value = true
}

function resumeMyActiveRoom() {
  const room = lobby.activeRoom
  if (!room) return
  if (lobby.activeRoomMode === 'netplay' || lobby.isHostOfActiveRoom) {
    const game = library.games.find((g) => g.id === room.gameId)
    if (game) {
      library.launchGame(game)
      return
    }
  } else {
    lobby.enterRemoteP2Play()
    return
  }
  showMultiplayer.value = true
}

watch(
  () => [lobby.canSeeMultiplayer, lobby.pendingJoinCode],
  ([canSee, code]) => {
    if (canSee && code) {
      showMultiplayer.value = true
    }
  }
)

onMounted(() => {
  pwa.initPwa()
  library.initLibrary()
})
</script>

<template>
  <div class="min-h-screen bg-zinc-950 text-zinc-100 relative">
    <div v-if="crtMode" class="crt-scanlines-light pointer-events-none fixed inset-0 z-30 opacity-50"></div>

    <!-- Splash limpio con Logo -->
    <div
      v-if="!auth.initialized"
      class="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center"
    >
      <BrandLogo size-class="h-20 w-20" rounded-class="rounded-2xl" />
      <div class="space-y-1.5">
        <p class="text-lg font-black tracking-widest uppercase text-white">
          ATLAS<span class="text-cyan-400">PROYECT</span>
        </p>
        <p class="flex items-center justify-center gap-2 text-xs text-zinc-400">
          <Loader2 class="h-4 w-4 text-cyan-400 animate-spin" />
          Iniciando tu salón...
        </p>
      </div>
    </div>

    <template v-else>
      <Navbar
        :crt-mode="crtMode"
        @open-import="showImport = true"
        @toggle-lobby="showLobby = !showLobby"
        @toggle-crt="crtMode = !crtMode"
        @open-admin="showAdmin = true"
        @open-auth="showAuth = true"
        @open-multiplayer="showMultiplayer = true"
        @open-ranking="showRanking = true"
        @open-feedback="openFeedback(null)"
      />

      <main class="mx-auto max-w-7xl px-4 pb-20 pt-5 space-y-8">
        <!-- Indicador de sincronización de catálogo -->
        <div
          v-if="auth.canAccessCloudCatalog && library.loading"
          class="flex items-center justify-center gap-2 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-200"
        >
          <Loader2 class="h-4 w-4 text-cyan-400 animate-spin" />
          Cargando catálogo de juegos...
        </div>

        <!-- Banner de RECONEXIÓN Sala 2P (solo si 2P está activo para el usuario) -->
        <div
          v-if="lobby.canSeeMultiplayer && lobby.activeRoom && !library.activeGame && !lobby.remoteP2Active"
          class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-500/50 bg-gradient-to-r from-emerald-500/15 via-zinc-900 to-cyan-500/15 px-4 py-3"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <RotateCcw class="h-4 w-4 text-emerald-400 shrink-0" />
            <p class="text-xs sm:text-sm font-bold text-white truncate">
              Tu sala <span class="font-mono text-emerald-300">{{ lobby.activeRoom.code }}</span> sigue activa:
              <span class="text-cyan-300">{{ lobby.activeRoom.gameTitle }}</span>
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button
              @click="showMultiplayer = true"
              class="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-bold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
            >
              Ver Sala / Chat
            </button>
            <button
              @click="resumeMyActiveRoom"
              class="rounded-lg bg-emerald-400 px-3.5 py-1 text-xs font-black text-zinc-950 hover:bg-emerald-300 cursor-pointer"
            >
              {{ lobby.isHostOfActiveRoom || lobby.activeRoomMode === 'netplay' ? 'Volver a la Partida' : 'Reconectar como P2' }}
            </button>
            <button
              v-if="lobby.canCloseRoom(lobby.activeRoom)"
              @click="lobby.closeRoom(lobby.activeRoom)"
              class="rounded-lg border border-red-500/40 bg-red-500/15 p-1.5 text-red-300 hover:bg-red-500/30 cursor-pointer"
              title="Cerrar sala definitivamente"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <!-- Banner de Transmisiones EN VIVO (solo si Admin activó Streaming) -->
        <div
          v-if="lobby.canUseStreaming && streamStore.otherLiveStreams.length"
          @click="streamStore.openSpectator(streamStore.otherLiveStreams[0].hostUid)"
          class="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/50 bg-gradient-to-r from-rose-600/20 via-zinc-900 to-amber-500/10 px-4 py-3 cursor-pointer hover:border-rose-400 transition"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-black uppercase text-white shrink-0">
              <Radio class="h-3 w-3 animate-pulse" /> EN VIVO
            </span>
            <p class="text-xs sm:text-sm font-bold text-white truncate">
              {{ streamStore.otherLiveStreams[0].hostName }} está jugando
              <span class="text-amber-300">{{ streamStore.otherLiveStreams[0].gameTitle }}</span>
            </p>
          </div>
          <span class="shrink-0 inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-xs font-black text-white">
            <Eye class="h-3.5 w-3.5" /> Ver ahora
          </span>
        </div>

        <!-- Banner de otras Salas 2P abiertas (solo si 2P está activo) -->
        <div
          v-if="lobby.canSeeMultiplayer && lobby.rooms.filter(r => r.id !== lobby.activeRoomId).length"
          @click="showMultiplayer = true"
          class="flex items-center justify-between gap-3 rounded-2xl border border-fuchsia-500/40 bg-gradient-to-r from-fuchsia-500/15 via-zinc-900 to-cyan-500/15 px-4 py-3 cursor-pointer hover:border-fuchsia-400 transition"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <Radio class="h-4 w-4 text-fuchsia-400 animate-pulse shrink-0" />
            <p class="text-xs sm:text-sm font-bold text-white truncate">
              Sala 2P disponible:
              <span class="text-cyan-300 font-semibold">
                {{ lobby.rooms.find(r => r.id !== lobby.activeRoomId)?.gameTitle }}
                ({{ lobby.rooms.find(r => r.id !== lobby.activeRoomId)?.hostName }})
              </span>
            </p>
          </div>
          <span class="shrink-0 inline-flex items-center gap-1 rounded-lg bg-fuchsia-500 px-3 py-1 text-xs font-black text-white">
            <Users class="h-3.5 w-3.5" /> Unirme
          </span>
        </div>

        <AccessGateCard
          v-if="!auth.canAccessCloudCatalog"
          @open-auth="showAuth = true"
          @open-import="showImport = true"
        />

        <HeroBanner
          v-else
          :game="library.featuredGame"
          @play="library.launchGame"
          @detail="library.openDetail"
          @open-import="showImport = true"
          @open-admin="showAdmin = true"
        />

        <GameCarousel
          v-if="auth.canAccessCloudCatalog && library.topSaloonGames.length"
          title="Top del Salón"
          :games="library.topSaloonGames"
          accent-class="bg-amber-400"
          @play="library.launchGame"
          @detail="library.openDetail"
          @edit="library.openEdit"
        />

        <GameCarousel
          v-if="auth.canAccessCloudCatalog && library.offlineGames.length"
          title="Listos sin Internet"
          :games="library.offlineGames"
          accent-class="bg-emerald-400"
          @play="library.launchGame"
          @detail="library.openDetail"
          @edit="library.openEdit"
        />

        <GameCarousel
          v-if="auth.canAccessCloudCatalog && library.recentGames.length"
          title="Seguir Jugando"
          :games="library.recentGames"
          accent-class="bg-fuchsia-500"
          :show-count="false"
          @play="library.launchGame"
          @detail="library.openDetail"
          @edit="library.openEdit"
        />

        <GameCarousel
          v-if="auth.canAccessCloudCatalog && library.favoriteGames.length"
          title="Mi Lista"
          :games="library.favoriteGames"
          accent-class="bg-amber-400"
          @play="library.launchGame"
          @detail="library.openDetail"
          @edit="library.openEdit"
        />

        <GameCarousel
          v-for="group in library.gamesBySystem"
          :key="group.system"
          :title="group.label"
          :games="group.items"
          accent-class="bg-cyan-400"
          @play="library.launchGame"
          @detail="library.openDetail"
          @edit="library.openEdit"
        />
      </main>

      <LobbyDrawer
        v-if="showLobby"
        @close="showLobby = false"
        @open-auth="showAuth = true"
        @open-feedback="openFeedback(null)"
      />
      <ImportModal v-if="showImport" @close="showImport = false" @open-admin="showAdmin = true" />
      <AdminPanelModal v-if="showAdmin && auth.isAdmin" @close="showAdmin = false" />
      <AuthModal v-if="showAuth" @close="showAuth = false" />
      <MultiplayerModal
        v-if="showMultiplayer && (lobby.canSeeMultiplayer || lobby.canUseStreaming)"
        @close="showMultiplayer = false"
      />
      <RankingModal v-if="showRanking && auth.canAccessCloudCatalog" @close="showRanking = false" />
      <FeedbackModal
        v-if="showFeedback && auth.canAccessCloudCatalog"
        :game="feedbackGame"
        @close="showFeedback = false"
      />

      <SpectatorModal
        v-if="lobby.canUseStreaming && streamStore.watchingStream"
        :stream="streamStore.watchingStream"
        @close="streamStore.closeSpectator"
      />

      <GameDetailModal
        v-if="library.detailGame"
        :game="library.detailGame"
        @close="library.closeDetail"
        @play="library.launchGame"
        @edit="library.openEdit"
        @open-multiplayer="showMultiplayer = true"
        @open-feedback="openFeedback"
      />

      <GameEditModal
        v-if="library.editingGame"
        :game="library.editingGame"
        @close="library.closeEdit"
      />

      <EmulatorPlayer
        v-if="library.activeGame"
        :game="library.activeGame"
        @close="library.closeGame"
      />

      <RemotePlayer2View
        v-else-if="lobby.canSeeMultiplayer && lobby.remoteP2Active && lobby.activeRoom"
        :room="lobby.activeRoom"
        @close="lobby.exitRemoteP2Play"
      />
    </template>
  </div>
</template>
