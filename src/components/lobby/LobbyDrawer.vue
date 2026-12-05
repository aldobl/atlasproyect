<script setup>
import { ref } from 'vue'
import {
  Users,
  X,
  Heart,
  Clock,
  HardDrive,
  Cpu,
  DownloadCloud,
  Trash2,
  RefreshCw,
  LogOut,
  LogIn,
} from 'lucide-vue-next'
import { useLobbyStore } from '../../stores/lobbyStore'
import { useLibraryStore } from '../../stores/libraryStore'
import { useAuthStore } from '../../stores/authStore'
import { useStatsStore } from '../../stores/statsStore'
import { formatBytes } from '../../services/offlineRomService'

const emit = defineEmits(['close', 'open-auth'])
const lobby = useLobbyStore()
const library = useLibraryStore()
const auth = useAuthStore()
const stats = useStatsStore()

const syncMsg = ref('')

async function handleClearCache() {
  await library.clearBrowserRomCache()
  syncMsg.value = 'Caché de ROMs vaciada.'
  setTimeout(() => (syncMsg.value = ''), 2200)
}

async function handleManualSync() {
  syncMsg.value = 'Sincronizando partidas...'
  const count = await library.syncPendingSavesToCloud()
  syncMsg.value = count > 0 ? `${count} partida(s) sincronizada(s) con Firebase.` : 'Todo al día.'
  setTimeout(() => (syncMsg.value = ''), 2500)
}

async function handleLogout() {
  await auth.signOut()
  emit('close')
}

function daysLeft(expiresAt) {
  const diff = Math.max(0, expiresAt - Date.now())
  return Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000)))
}
</script>

<template>
  <div class="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-xs" @click.self="emit('close')">
    <aside class="w-84 max-w-[90vw] border-l border-zinc-800 bg-zinc-950 p-5 shadow-2xl flex flex-col justify-between h-full overflow-y-auto">
      <div class="space-y-5">
        <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h3 class="font-bold text-white flex items-center gap-2">
            <Users class="h-5 w-5 text-fuchsia-400" /> Perfil AtlasProyect
          </h3>
          <button @click="emit('close')" class="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
            <X class="h-5 w-5" />
          </button>
        </div>

        <!-- Tarjeta de Cuenta Firebase -->
        <div class="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 space-y-3">
          <div v-if="auth.isLoggedIn" class="flex items-center gap-3">
            <img
              v-if="auth.photoURL"
              :src="auth.photoURL"
              :alt="auth.displayName"
              class="h-10 w-10 rounded-full object-cover border border-fuchsia-500/40"
            />
            <div v-else class="flex h-10 w-10 items-center justify-center rounded-full bg-fuchsia-600 font-black text-white">
              {{ auth.displayName.charAt(0).toUpperCase() }}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <p class="truncate text-sm font-bold text-white">{{ auth.displayName }}</p>
                <span :class="['rounded border px-1.5 py-0.2 text-[9px] font-bold uppercase', auth.roleBadge.classes]">{{ auth.roleBadge.label }}</span>
              </div>
              <p class="truncate text-[11px] text-zinc-400">{{ auth.email }}</p>
            </div>
          </div>

          <div v-else class="space-y-2">
            <p class="text-xs text-zinc-300 font-semibold">Modo Invitado</p>
            <p class="text-[11px] text-zinc-400">
              Inicia sesión para respaldar tus partidas y favoritos en Firebase.
            </p>
            <button
              @click="emit('close'); emit('open-auth')"
              class="flex w-full items-center justify-center gap-1.5 rounded-lg bg-fuchsia-600 py-2 text-xs font-bold text-white hover:bg-fuchsia-500 cursor-pointer"
            >
              <LogIn class="h-3.5 w-3.5" /> Iniciar Sesión / Registrarse
            </button>
          </div>

          <div v-if="auth.isLoggedIn" class="flex gap-2">
            <button
              @click="handleManualSync"
              :disabled="library.syncingSaves"
              class="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-zinc-800 py-1.5 text-xs font-bold text-cyan-300 hover:bg-zinc-700 cursor-pointer"
            >
              <RefreshCw :class="['h-3.5 w-3.5', library.syncingSaves ? 'animate-spin' : '']" />
              Sincronizar ({{ library.pendingSyncCount }})
            </button>
            <button
              @click="handleLogout"
              class="flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/20 cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <p v-if="syncMsg" class="rounded-lg bg-zinc-900 px-3 py-2 text-xs text-cyan-300">
          {{ syncMsg }}
        </p>

        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
            <HardDrive class="mx-auto h-4 w-4 text-cyan-400 mb-1" />
            <p class="text-base font-black text-white">{{ library.games.length }}</p>
            <p class="text-[10px] text-zinc-400">Juegos</p>
          </div>
          <div class="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
            <Heart class="mx-auto h-4 w-4 text-fuchsia-400 mb-1" />
            <p class="text-base font-black text-white">{{ library.favoriteGames.length }}</p>
            <p class="text-[10px] text-zinc-400">Mi Lista</p>
          </div>
          <div class="rounded-xl border border-zinc-800 bg-zinc-900/70 p-2.5">
            <Clock class="mx-auto h-4 w-4 text-amber-400 mb-1" />
            <p class="text-base font-black text-white">{{ library.recentGames.length }}</p>
            <p class="text-[10px] text-zinc-400">Recientes</p>
          </div>
        </div>

        <!-- Tus Estadísticas de Juego -->
        <div v-if="stats.myStats" class="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 flex items-center justify-between">
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-amber-300">Tu Tiempo Jugado</p>
            <p class="text-base font-black text-white">{{ stats.formatDuration(stats.myStats.totalSeconds) }}</p>
          </div>
          <div class="text-right">
            <p class="text-[11px] text-zinc-400">Partidas</p>
            <p class="text-base font-black text-cyan-300">{{ stats.myStats.totalPlays || 0 }}</p>
          </div>
        </div>

        <!-- Diagnóstico Hardware -->
        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-1">
          <p class="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <Cpu class="h-3.5 w-3.5" /> Tu Dispositivo
          </p>
          <p class="text-xs font-semibold text-white">{{ library.deviceProfile.label }}</p>
          <p class="text-[11px] text-zinc-400">
            CPU: {{ library.deviceProfile.cores }} hilos · RAM: {{ library.deviceProfile.ramGb ? `${library.deviceProfile.ramGb} GB+` : 'Oculta' }}
          </p>
        </div>

        <!-- Bóveda Offline -->
        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-2.5">
          <p class="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
            <DownloadCloud class="h-3.5 w-3.5" /> Bóveda Offline ({{ library.offlineList.length }}/{{ library.maxOfflineGames }})
          </p>

          <div v-if="library.offlineList.length" class="space-y-1.5">
            <div
              v-for="item in library.offlineList"
              :key="item.id"
              class="flex items-center justify-between gap-2 rounded-lg bg-zinc-950 px-2.5 py-1.5 text-xs"
            >
              <div class="min-w-0">
                <p class="truncate font-semibold text-zinc-200">{{ item.title }}</p>
                <p class="text-[10px] text-zinc-500">
                  {{ formatBytes(item.sizeBytes) }} · Expira en {{ daysLeft(item.expiresAt) }}d
                </p>
              </div>
              <button
                @click="library.deleteGameOffline(item.id)"
                class="rounded p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                title="Liberar espacio"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <p v-else class="text-[11px] text-zinc-500">
            Guarda hasta 3 juegos desde su ficha para jugarlos sin internet por 7 días.
          </p>
        </div>

        <!-- Caché Automática de ROMs del Navegador -->
        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
              <HardDrive class="h-3.5 w-3.5" /> Caché Rápida ({{ library.browserCacheSummary.count }})
            </p>
            <span class="text-[11px] font-mono text-zinc-400">
              {{ formatBytes(library.browserCacheSummary.totalBytes) }}
            </span>
          </div>
          <p class="text-[11px] text-zinc-400 leading-relaxed">
            Las ROMs abiertas se guardan automáticamente aquí para no volver a descargarlas de la nube.
          </p>
          <button
            v-if="library.browserCacheSummary.count"
            @click="handleClearCache"
            class="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 text-xs font-bold text-zinc-300 hover:border-red-500/40 hover:text-red-300 cursor-pointer"
          >
            <Trash2 class="h-3.5 w-3.5" /> Vaciar caché del navegador
          </button>
        </div>
      </div>

      <p class="pt-4 text-[11px] text-zinc-500 font-mono">AtlasProyect v0.13 — Caché ROMs + Cambio en Vivo + Netplay Fix</p>
    </aside>
  </div>
</template>
