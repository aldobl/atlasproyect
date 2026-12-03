<script setup>
import { ref } from 'vue'
import { X, Trophy, Gamepad2, Clock, Flame, Play } from 'lucide-vue-next'
import { useStatsStore } from '../../stores/statsStore'
import { useLibraryStore } from '../../stores/libraryStore'
import { SYSTEMS } from '../../services/coreMapper'

const emit = defineEmits(['close'])
const stats = useStatsStore()
const library = useLibraryStore()

const activeTab = ref('players') // 'players' | 'games'

function playFromRanking(gameId) {
  const g = library.games.find((x) => x.id === gameId)
  if (!g) return
  emit('close')
  library.launchGame(g)
}

function medalClass(idx) {
  if (idx === 0) return 'bg-amber-400 text-zinc-950'
  if (idx === 1) return 'bg-zinc-300 text-zinc-950'
  if (idx === 2) return 'bg-orange-500 text-zinc-950'
  return 'bg-zinc-800 text-zinc-300'
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div>
          <h2 class="text-lg font-bold text-white flex items-center gap-2">
            <Trophy class="h-5 w-5 text-amber-400" />
            Ranking & Estadísticas del Salón
          </h2>
          <p class="text-[11px] text-zinc-400">
            Horas jugadas, partidas iniciadas y los favoritos de AtlasProyect.
          </p>
        </div>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <div class="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-900 p-1 text-xs">
        <button
          @click="activeTab = 'players'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer', activeTab === 'players' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Ranking Jugadores ({{ stats.userStats.length }})
        </button>
        <button
          @click="activeTab = 'games'"
          :class="['rounded-lg py-2 font-bold transition cursor-pointer', activeTab === 'games' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white']"
        >
          Top Juegos ({{ stats.gameStats.length }})
        </button>
      </div>

      <!-- TAB 1: JUGADORES -->
      <div v-if="activeTab === 'players'" class="space-y-2.5">
        <div v-if="!stats.userStats.length" class="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          Aún no hay partidas registradas. ¡Juega cualquier título para inaugurar el ranking!
        </div>

        <div
          v-for="(u, idx) in stats.userStats"
          :key="u.uid"
          class="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5"
        >
          <div class="flex items-center gap-3 min-w-0">
            <span :class="['flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black', medalClass(idx)]">
              #{{ idx + 1 }}
            </span>
            <img
              v-if="u.photoURL"
              :src="u.photoURL"
              :alt="u.displayName"
              class="h-8 w-8 rounded-full object-cover border border-zinc-700 shrink-0"
            />
            <div class="min-w-0">
              <p class="truncate text-sm font-bold text-white">{{ u.displayName }}</p>
              <p class="truncate text-[11px] text-zinc-400">
                {{ u.totalPlays || 0 }} partidas · Favorita: {{ SYSTEMS[u.favoriteSystem]?.label || u.favoriteSystem || 'Arcade' }}
              </p>
            </div>
          </div>

          <div class="text-right shrink-0">
            <p class="inline-flex items-center gap-1 rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-1 font-mono text-xs font-bold text-cyan-300">
              <Clock class="h-3 w-3" /> {{ stats.formatDuration(u.totalSeconds) }}
            </p>
          </div>
        </div>
      </div>

      <!-- TAB 2: TOP JUEGOS -->
      <div v-if="activeTab === 'games'" class="space-y-2.5">
        <div v-if="!stats.gameStats.length" class="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          Todavía no hay estadísticas de juegos.
        </div>

        <div
          v-for="(g, idx) in stats.gameStats.slice(0, 20)"
          :key="g.gameId"
          class="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2.5"
        >
          <div class="flex items-center gap-3 min-w-0">
            <span :class="['flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black', medalClass(idx)]">
              #{{ idx + 1 }}
            </span>
            <div class="h-12 w-9 shrink-0 overflow-hidden rounded-md border border-zinc-700 bg-zinc-950 flex items-center justify-center">
              <img v-if="g.cover" :src="g.cover" :alt="g.title" class="h-full w-full object-cover" />
              <Gamepad2 v-else class="h-4 w-4 text-zinc-500" />
            </div>
            <div class="min-w-0">
              <p class="truncate text-sm font-bold text-white">{{ g.title }}</p>
              <p class="text-[11px] text-zinc-400 flex items-center gap-2">
                <span class="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <Flame class="h-3 w-3" /> {{ g.plays || 0 }} jugadas
                </span>
                <span>· {{ stats.formatDuration(g.totalSeconds) }}</span>
              </p>
            </div>
          </div>

          <button
            v-if="library.games.some((x) => x.id === g.gameId)"
            @click="playFromRanking(g.gameId)"
            class="shrink-0 rounded-lg bg-cyan-400 p-2 text-zinc-950 hover:bg-cyan-300 cursor-pointer"
            title="Jugar ahora"
          >
            <Play class="h-4 w-4 fill-current" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
