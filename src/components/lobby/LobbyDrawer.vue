<script setup>
import { ref } from 'vue'
import {
  Users,
  X,
  Heart,
  Clock,
  HardDrive,
  Globe,
  Cpu,
  DownloadCloud,
  Trash2,
  RefreshCw,
} from 'lucide-vue-next'
import { useLobbyStore } from '../../stores/lobbyStore'
import { useLibraryStore } from '../../stores/libraryStore'
import { formatBytes } from '../../services/offlineRomService'

const emit = defineEmits(['close'])
const lobby = useLobbyStore()
const library = useLibraryStore()

const tempName = ref(lobby.playerName)
const tempNetplay = ref(lobby.netplayServerUrl)
const savedNotice = ref(false)

function saveProfile() {
  lobby.setPlayerName(tempName.value)
  lobby.setNetplayServerUrl(tempNetplay.value)
  savedNotice.value = true
  setTimeout(() => (savedNotice.value = false), 1800)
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

        <div class="space-y-2">
          <label class="text-xs text-zinc-400">Tu Nickname Arcade</label>
          <input
            v-model="tempName"
            @keyup.enter="saveProfile"
            class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-fuchsia-400 focus:outline-none"
          />
        </div>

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

        <!-- Diagnóstico de Hardware -->
        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-1.5">
          <p class="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <Cpu class="h-3.5 w-3.5" /> Tu Dispositivo
          </p>
          <p class="text-xs font-semibold text-white">{{ library.deviceProfile.label }}</p>
          <p class="text-[11px] text-zinc-400">
            CPU: {{ library.deviceProfile.cores }} hilos · RAM: {{ library.deviceProfile.ramGb ? `${library.deviceProfile.ramGb} GB+` : 'Oculta por navegador' }}
          </p>
        </div>

        <!-- Bóveda Offline (máx 3 ROMs) -->
        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-2.5">
          <div class="flex items-center justify-between">
            <p class="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <DownloadCloud class="h-3.5 w-3.5" /> Bóveda Offline ({{ library.offlineList.length }}/{{ library.maxOfflineGames }})
            </p>
            <span
              v-if="library.pendingSyncCount"
              class="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300"
              title="Partidas guardadas en IndexedDB listas para sincronizar con Firebase"
            >
              <RefreshCw class="h-2.5 w-2.5" /> {{ library.pendingSyncCount }} save(s)
            </span>
          </div>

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
            Abre la ficha de cualquier juego y toca <strong>Guardar Offline</strong> para tenerlo disponible sin internet por 7 días.
          </p>
        </div>

        <!-- Netplay & Firebase -->
        <div class="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5 space-y-2">
          <p class="text-xs font-bold uppercase tracking-wider text-fuchsia-400 flex items-center gap-1.5">
            <Globe class="h-3.5 w-3.5" /> Netplay / Cuentas (v0.5)
          </p>
          <p class="text-[11px] text-zinc-400">
            Próxima fase: inicio de sesión con Firebase para sincronizar tus partidas guardadas offline entre celular y PC + salas 2P.
          </p>
          <input
            v-model="tempNetplay"
            type="url"
            placeholder="URL Servidor Netplay WebRTC (opcional)"
            class="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-white placeholder-zinc-600 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <button
          @click="saveProfile"
          class="w-full rounded-xl bg-fuchsia-600 py-2 text-xs font-bold text-white hover:bg-fuchsia-500 transition cursor-pointer"
        >
          {{ savedNotice ? 'Guardado ✓' : 'Guardar preferencias' }}
        </button>
      </div>

      <p class="pt-4 text-[11px] text-zinc-500 font-mono">AtlasProyect v0.4 — Admin R2 + Offline Vault</p>
    </aside>
  </div>
</template>
