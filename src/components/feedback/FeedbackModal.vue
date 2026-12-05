<script setup>
import { ref } from 'vue'
import { X, MessageSquarePlus, Send, CheckCircle2, Gamepad2 } from 'lucide-vue-next'
import { submitFeedbackInCloud } from '../../services/firebaseService'
import { useAuthStore } from '../../stores/authStore'
import { useLibraryStore } from '../../stores/libraryStore'

const props = defineProps({
  game: { type: Object, default: null },
})
const emit = defineEmits(['close'])

const auth = useAuthStore()
const library = useLibraryStore()

const category = ref(props.game ? 'bug' : 'suggestion')
const message = ref('')
const sending = ref(false)
const sent = ref(false)
const errMsg = ref('')

const CATEGORIES = [
  { id: 'suggestion', label: 'Sugerencia' },
  { id: 'bug', label: 'Error en juego' },
  { id: 'performance', label: 'Rendimiento / Lag' },
  { id: 'request', label: 'Pedir un juego' },
]

async function handleSubmit() {
  if (!message.value.trim()) return
  sending.value = true
  errMsg.value = ''
  try {
    await submitFeedbackInCloud({
      user: { uid: auth.uid, displayName: auth.displayName, email: auth.email },
      category: category.value,
      message: message.value,
      game: props.game,
      device: library.deviceProfile,
    })
    sent.value = true
    message.value = ''
  } catch (err) {
    errMsg.value = err.message || 'No se pudo enviar tu comentario.'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl space-y-4">
      <div class="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div>
          <h2 class="text-base font-bold text-white flex items-center gap-2">
            <MessageSquarePlus class="h-5 w-5 text-cyan-400" />
            Enviar Feedback
          </h2>
          <p class="text-[11px] text-zinc-400">
            Ayúdanos a pulir AtlasProyect reportando fallos o pidiendo juegos.
          </p>
        </div>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <div v-if="sent" class="py-6 text-center space-y-3">
        <CheckCircle2 class="mx-auto h-11 w-11 text-emerald-400" />
        <p class="text-base font-black text-white">¡Gracias por tu comentario!</p>
        <p class="text-xs text-zinc-400">El administrador lo recibirá directo en su panel.</p>
        <button
          @click="emit('close')"
          class="rounded-xl bg-cyan-400 px-6 py-2 text-xs font-black text-zinc-950 hover:bg-cyan-300 cursor-pointer"
        >
          Volver al catálogo
        </button>
      </div>

      <form v-else @submit.prevent="handleSubmit" class="space-y-4">
        <div
          v-if="game"
          class="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200"
        >
          <Gamepad2 class="h-4 w-4 text-cyan-400 shrink-0" />
          <span class="truncate">Sobre el juego: <strong>{{ game.title }}</strong></span>
        </div>

        <div class="grid grid-cols-2 gap-1.5">
          <button
            v-for="cat in CATEGORIES"
            :key="cat.id"
            type="button"
            @click="category = cat.id"
            :class="[
              'rounded-xl border py-2 px-3 text-xs font-bold transition cursor-pointer',
              category === cat.id
                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300'
                : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white',
            ]"
          >
            {{ cat.label }}
          </button>
        </div>

        <div>
          <label class="block text-xs font-semibold text-zinc-400 mb-1">Tu comentario</label>
          <textarea
            v-model="message"
            rows="4"
            maxlength="600"
            required
            placeholder="Cuéntanos qué pasó, cómo corrió en tu equipo o qué juego te gustaría ver..."
            class="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-xs text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
          ></textarea>
          <p class="mt-1 text-[10px] text-zinc-500">
            Se adjunta automáticamente tu tipo de dispositivo ({{ library.deviceProfile.browser }} · {{ library.deviceProfile.label }}) para diagnosticar rendimiento.
          </p>
        </div>

        <p v-if="errMsg" class="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
          {{ errMsg }}
        </p>

        <button
          type="submit"
          :disabled="sending || !message.trim()"
          class="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-2.5 text-sm font-black text-zinc-950 hover:bg-cyan-300 disabled:opacity-40 cursor-pointer"
        >
          <Send class="h-4 w-4" />
          {{ sending ? 'Enviando...' : 'Enviar comentario' }}
        </button>
      </form>
    </div>
  </div>
</template>
