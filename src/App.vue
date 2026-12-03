<script setup>
import { ref, onMounted } from 'vue'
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

    <Navbar
      :crt-mode="crtMode"
      @open-import="showImport = true"
      @toggle-lobby="showLobby = !showLobby"
      @toggle-crt="crtMode = !crtMode"
      @open-admin="showAdmin = true"
      @open-auth="showAuth = true"
    />

    <main class="mx-auto max-w-7xl px-4 pb-20 pt-6 space-y-10">
      <!-- Si el usuario NO está autorizado aún (Invitado / Pendiente / Rechazado), mostramos la puerta de acceso -->
      <AccessGateCard
        v-if="!auth.canAccessCloudCatalog"
        @open-auth="showAuth = true"
        @open-import="showImport = true"
      />

      <!-- Si está autorizado (Jugador Aprobado o Admin), mostramos el Hero completo del catálogo -->
      <HeroBanner
        v-else
        :game="library.featuredGame"
        @play="library.launchGame"
        @detail="library.openDetail"
        @open-import="showImport = true"
        @open-admin="showAdmin = true"
      />

      <!-- Carruseles (si es invitado solo vería aquí ROMs que haya cargado manualmente desde su teléfono) -->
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
  </div>
</template>
