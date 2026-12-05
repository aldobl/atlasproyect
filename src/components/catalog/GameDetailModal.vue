<script setup>
import { computed, ref } from 'vue'
import {
  X,
  Play,
  Heart,
  Pencil,
  Cpu,
  Calendar,
  Tag,
  Gamepad2,
  AlertTriangle,
  DownloadCloud,
  Trash2,
  Server,
  Users,
  MessageSquarePlus,
} from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'
import { SYSTEMS, getCoreForGame, isMultiplayerCompatible } from '../../services/coreMapper'
import { useLobbyStore } from '../../stores/lobbyStore'
import { formatBytes } from '../../services/offlineRomService'

const props = defineProps({
  game: { type: Object, required: true },
})
const emit = defineEmits(['close', 'play', 'edit', 'open-multiplayer', 'open-feedback'])

const library = useLibraryStore()
const lobby = useLobbyStore()
const canMultiplayer = computed(() => lobby.canSeeMultiplayer && isMultiplayerCompatible(props.game))
const offlineError = ref('')

const sysMeta = computed(() => SYSTEMS[props.game.system] || SYSTEMS.arcade)
const activeCore = computed(() => getCoreForGame(props.game))
const fav = computed(() => library.isFavorite(props.game.id))
const canEdit = computed(() => library.isAdmin || props.game.isLocal)
const isDownloading = computed(() => library.downloadingOfflineId === props.game.id)

async function handleQuickCreate2P() {
  try {
    await lobby.createRoom(props.game)
    emit('close')
    emit('open-multiplayer')
  } catch (err) {
    offlineError.value = err.message
  }
}

async function toggleOffline() {
  offlineError.value = ''
  try {
    if (props.game.isOfflineReady) {
      await library.deleteGameOffline(props.game.id)
    } else {
      await library.downloadGameOffline(props.game)
    }
  } catch (err) {
    offlineError.value = err.message
  }
}
</script>

<template>
  <div
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-2xl overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950 shadow-2xl max-h-[92vh] overflow-y-auto">
      <div class="relative h-56 sm:h-64 w-full overflow-hidden bg-zinc-900">
        <img
          v-if="game.cover"
          :src="game.cover"
          :alt="game.title"
          class="h-full w-full object-cover opacity-55 blur-[2px] scale-105"
        />
        <div v-else :class="['h-full w-full bg-gradient-to-br opacity-60', sysMeta.color]"></div>
        <div class="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent"></div>

        <button
          @click="emit('close')"
          class="absolute top-4 right-4 rounded-full bg-zinc-950/80 p-2 text-zinc-300 hover:bg-zinc-800 hover:text-white transition cursor-pointer"
        >
          <X class="h-5 w-5" />
        </button>

        <div class="absolute bottom-4 left-5 right-5 flex items-end gap-4">
          <div class="hidden sm:flex h-36 w-28 shrink-0 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-xl items-center justify-center">
            <img v-if="game.cover" :src="game.cover" :alt="game.title" class="h-full w-full object-cover" />
            <Gamepad2 v-else class="h-10 w-10 text-zinc-500" />
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span :class="['inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider', sysMeta.badge]">
                {{ sysMeta.label }}
              </span>
              <span
                v-if="game.compat"
                :class="['inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold', game.compat.color]"
              >
                {{ game.compat.badge }}
              </span>
            </div>
            <h2 class="text-2xl sm:text-3xl font-black text-white truncate">{{ game.title }}</h2>
          </div>
        </div>
      </div>

      <div class="p-5 sm:p-6 space-y-5">
        <div
          v-if="game.compat?.warning || game.warning"
          class="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
        >
          <AlertTriangle class="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{{ game.warning || game.compat.warning }}</span>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 text-xs text-zinc-400">
          <span v-if="library.isAdmin" class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1">
            <Cpu class="h-3.5 w-3.5 text-cyan-400" /> {{ activeCore }}
          </span>
          <span v-if="library.isAdmin && game.sourceName" class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1">
            <Server class="h-3.5 w-3.5 text-emerald-400" /> {{ game.sourceName }}
          </span>
          <span v-if="game.sizeBytes" class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1 font-mono">
            {{ formatBytes(game.sizeBytes) }}
          </span>
          <span v-if="game.genre" class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1">
            <Tag class="h-3.5 w-3.5 text-fuchsia-400" /> {{ game.genre }}
          </span>
          <span v-if="game.year" class="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-2.5 py-1 font-mono">
            <Calendar class="h-3.5 w-3.5 text-amber-400" /> {{ game.year }}
          </span>
        </div>

        <p class="text-sm text-zinc-300 leading-relaxed">
          {{ game.description || 'Listo para ejecutar con los ajustes preconfigurados de AtlasProyect.' }}
        </p>

        <p v-if="offlineError" class="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
          {{ offlineError }}
        </p>

        <div class="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            @click="emit('play', game)"
            class="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl bg-cyan-400 px-7 py-3 text-sm font-black text-zinc-950 hover:bg-cyan-300 transition shadow-lg shadow-cyan-500/20 cursor-pointer"
          >
            <Play class="h-5 w-5 fill-current" />
            {{ game.compat?.status === 'heavy' ? 'PROBAR IGUAL' : 'JUGAR' }}
          </button>

          <button
            v-if="canMultiplayer"
            @click="handleQuickCreate2P"
            class="flex items-center gap-2 rounded-xl border border-fuchsia-500/50 bg-fuchsia-500/15 px-4 py-3 text-xs sm:text-sm font-bold text-fuchsia-200 hover:bg-fuchsia-500/25 transition cursor-pointer"
          >
            <Users class="h-4 w-4 text-fuchsia-400" /> Sala 2P
          </button>

          <button
            v-if="!game.isLocal"
            @click="toggleOffline"
            :disabled="isDownloading"
            :class="[
              'flex items-center gap-2 rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold transition cursor-pointer disabled:opacity-50',
              game.isOfflineReady
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-red-500/15 hover:border-red-500/40 hover:text-red-300'
                : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-emerald-400/50 hover:text-emerald-300',
            ]"
          >
            <Trash2 v-if="game.isOfflineReady" class="h-4 w-4" />
            <DownloadCloud v-else class="h-4 w-4" />
            {{
              isDownloading
                ? 'Descargando...'
                : game.isOfflineReady
                  ? 'Quitar Offline'
                  : `Guardar Offline (${library.offlineList.length}/${library.maxOfflineGames})`
            }}
          </button>

          <button
            @click="library.toggleFavorite(game.id)"
            :class="[
              'flex items-center gap-2 rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold transition cursor-pointer',
              fav
                ? 'border-fuchsia-500/50 bg-fuchsia-500/15 text-fuchsia-300'
                : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800',
            ]"
          >
            <Heart :class="['h-4 w-4', fav ? 'fill-current' : '']" />
            {{ fav ? 'En Mi Lista' : 'Mi Lista' }}
          </button>

          <button
            @click="emit('close'); emit('open-feedback', game)"
            class="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-xs sm:text-sm font-semibold text-zinc-300 hover:border-cyan-400/50 hover:text-cyan-300 transition cursor-pointer"
          >
            <MessageSquarePlus class="h-4 w-4" /> Reportar / Sugerir
          </button>

          <button
            v-if="canEdit"
            @click="emit('edit', game)"
            class="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-3 text-xs sm:text-sm font-bold text-amber-300 hover:bg-amber-500/25 transition cursor-pointer"
          >
            <Pencil class="h-4 w-4" /> Editar (Admin)
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
