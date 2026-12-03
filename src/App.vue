<script setup>
import { ref, onMounted } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { useLibraryStore } from './stores/libraryStore'
import { useAuthStore } from './stores/authStore'
import Navbar from './components/layout/Navbar.vue'
import HeroBanner from './components/catalog/HeroBanner.vue'
import GameCarousel from './components/catalog/GameCarousel.vue'
import GameDetailModal from './components/catalog/GameDetailModal.vue'
import GameEditModal from './components/catalog/GameEditModal.vue'
import ImportModal from './components/source/ImportModal.vue'
import LobbyDrawer from './components/lobby/LobbyDrawer.vue'
import AdminPanelModal from './components/admin/AdminPanelModal.vue'
import AuthModal from './components/auth/AuthModal.vue'
import AccessGateCard from './components/auth/AccessGateCard.vue'
import EmulatorPlayer from './components/emulator/EmulatorPlayer.vue'

const library = useLibraryStore()
const auth = useAuthStore()

const showImport = ref(false)
const showLobby = ref(false)
const showAdmin = ref(false)
const showAuth = ref(false)
const crtMode = ref(false)

onMounted(() => {
  library.initLibrary()
})
</script>

<template>
  <div class="min-h-screen bg-zinc-950 text-zinc-100 relative">
    <div v-if="crtMode" class="crt-scanlines-light pointer-events-none fixed inset-0 z-30 opacity-50"></div>

    <!-- Splash limpio mientras Firebase restaura la sesión (cero parpadeo de Invitado) -->
    <div
      v-if="!auth.initialized"
      class="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center"
    >
      <div class="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-fuchsia-600 shadow-2xl shadow-orange-500/25 font-black text-zinc-950 text-3xl">
        A
      </div>
      <div class="space-y-1.5">
        <p class="text-lg font-black tracking-widest uppercase text-white">
          ATLAS<span class="text-cyan-400">PROYECT</span>
        </p>
        <p class="flex items-center justify-center gap-2 text-xs text-zinc-400">
          <Loader2 class="h-4 w-4 text-cyan-400 animate-spin" />
          Restaurando tu sesión...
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
      />

      <main class="mx-auto max-w-7xl px-4 pb-20 pt-6 space-y-10">
        <!-- Indicador sutil mientras sincroniza bóvedas Cloudflare R2 -->
        <div
          v-if="auth.canAccessCloudCatalog && library.loading"
          class="flex items-center justify-center gap-2 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-200"
        >
          <Loader2 class="h-4 w-4 text-cyan-400 animate-spin" />
          Sincronizando tus bóvedas de juegos...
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
          v-if="auth.canAccessCloudCatalog && library.offlineGames.length"
          title="Listos sin Internet (Bóveda Offline)"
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

      <LobbyDrawer v-if="showLobby" @close="showLobby = false" @open-auth="showAuth = true" />
      <ImportModal v-if="showImport" @close="showImport = false" @open-admin="showAdmin = true" />
      <AdminPanelModal v-if="showAdmin && auth.isAdmin" @close="showAdmin = false" />
      <AuthModal v-if="showAuth" @close="showAuth = false" />

      <GameDetailModal
        v-if="library.detailGame"
        :game="library.detailGame"
        @close="library.closeDetail"
        @play="library.launchGame"
        @edit="library.openEdit"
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
    </template>
  </div>
</template>
