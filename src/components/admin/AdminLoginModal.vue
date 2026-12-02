<script setup>
import { ref } from 'vue'
import { X, ShieldCheck, Shield, LogOut, Cloud, Lock } from 'lucide-vue-next'
import { useLibraryStore } from '../../stores/libraryStore'

const emit = defineEmits(['close'])
const library = useLibraryStore()

const keyInput = ref('')
const checking = ref(false)
const errorMsg = ref('')

async function handleUnlock() {
  if (!keyInput.value.trim()) return
  checking.value = true
  errorMsg.value = ''
  try {
    await library.unlockAdmin(keyInput.value.trim())
    keyInput.value = ''
  } catch (err) {
    errorMsg.value = err.message
  } finally {
    checking.value = false
  }
}

function handleLogout() {
  library.lockAdmin()
  emit('close')
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl space-y-5">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <h2 class="text-lg font-bold text-white flex items-center gap-2">
          <ShieldCheck v-if="library.isAdmin" class="h-5 w-5 text-amber-400" />
          <Shield v-else class="h-5 w-5 text-cyan-400" />
          Panel Administrador
        </h2>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Vista cuando Admin ya está desbloqueado -->
      <div v-if="library.isAdmin" class="space-y-4">
        <div class="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-1.5">
          <p class="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Cloud class="h-4 w-4" /> Modo Admin Conectado a Cloudflare R2
          </p>
          <p class="text-xs text-zinc-300 leading-relaxed">
            Ahora verás el ícono de lápiz en todas las carátulas. Cualquier portada, título, núcleo, ajuste de VSync o nivel de hardware que guardes se aplicará automáticamente a <strong>todos los jugadores</strong>.
          </p>
        </div>

        <div class="grid grid-cols-2 gap-2.5 text-center">
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-white">{{ library.games.filter(g => !g.hidden).length }}</p>
            <p class="text-[11px] text-zinc-400">Publicados</p>
          </div>
          <div class="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <p class="text-xl font-black text-amber-300">{{ library.games.filter(g => g.hidden).length }}</p>
            <p class="text-[11px] text-zinc-400">Ocultos / Borrador</p>
          </div>
        </div>

        <button
          @click="handleLogout"
          class="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 py-2.5 text-xs font-bold text-red-300 hover:bg-red-500/20 transition cursor-pointer"
        >
          <LogOut class="h-4 w-4" /> Salir del Modo Administrador (Vista Jugador)
        </button>
      </div>

      <!-- Formulario de ingreso con ADMIN_KEY -->
      <form v-else @submit.prevent="handleUnlock" class="space-y-4">
        <p class="text-xs text-zinc-400 leading-relaxed">
          Ingresa tu <code class="text-cyan-300">ADMIN_KEY</code> configurada en tu Cloudflare Worker para editar fichas, subir carátulas al bucket R2 y afinar núcleos/VSync para tus jugadores.
        </p>

        <div class="relative">
          <Lock class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            v-model="keyInput"
            type="password"
            placeholder="Clave secreta ADMIN_KEY..."
            required
            class="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <p v-if="errorMsg" class="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
          {{ errorMsg }}
        </p>

        <button
          type="submit"
          :disabled="checking"
          class="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-black text-zinc-950 hover:bg-amber-300 disabled:opacity-50 transition cursor-pointer"
        >
          {{ checking ? 'Verificando en Cloudflare...' : 'Desbloquear Modo Admin' }}
        </button>
      </form>
    </div>
  </div>
</template>
