<script setup>
import { ref, watch, nextTick } from 'vue'
import { Send } from 'lucide-vue-next'
import { useAuthStore } from '../../stores/authStore'

const props = defineProps({
  messages: { type: Array, default: () => [] },
  placeholder: { type: String, default: 'Escribe un mensaje...' },
  emptyText: { type: String, default: 'Sé el primero en escribir aquí.' },
  quickReplies: {
    type: Array,
    default: () => ['¡Listo! 👍', 'Inserta moneda 🪙', 'Espera 1 min', '¡Buena! 🔥', '¡GG!'],
  },
  compact: { type: Boolean, default: false },
})

const emit = defineEmits(['send'])
const auth = useAuthStore()

const draft = ref('')
const listRef = ref(null)

function formatTime(ts) {
  if (!ts) return ''
  try {
    return new Date(Number(ts)).toLocaleTimeString('es-CL', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (listRef.value) {
      listRef.value.scrollTop = listRef.value.scrollHeight
    }
  })
}

watch(
  () => props.messages.length,
  () => scrollToBottom(),
  { immediate: true }
)

function handleSend(text = null) {
  const msg = (text !== null ? text : draft.value).trim()
  if (!msg) return
  emit('send', msg)
  if (text === null) draft.value = ''
  scrollToBottom()
}
</script>

<template>
  <div class="flex flex-col h-full min-h-0">
    <!-- Lista de mensajes con burbujas modernas -->
    <div
      ref="listRef"
      :class="[
        'flex-1 overflow-y-auto space-y-2 pr-1',
        compact ? 'min-h-[150px] max-h-[260px]' : 'min-h-[180px]',
      ]"
    >
      <p
        v-if="!messages.length"
        class="py-8 text-center text-xs text-zinc-500"
      >
        {{ emptyText }}
      </p>

      <div
        v-for="(m, idx) in messages"
        :key="m.id || idx"
        :class="['flex flex-col', m.uid === auth.uid ? 'items-end' : 'items-start']"
      >
        <div
          :class="[
            'max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-relaxed shadow',
            m.uid === auth.uid
              ? 'rounded-br-sm bg-gradient-to-r from-cyan-500 to-sky-500 text-zinc-950 font-medium'
              : 'rounded-bl-sm border border-zinc-800 bg-zinc-900 text-zinc-100',
          ]"
        >
          <div class="flex items-center justify-between gap-3 mb-0.5">
            <span
              :class="[
                'text-[10px] font-black',
                m.uid === auth.uid ? 'text-zinc-900/80' : 'text-cyan-300',
              ]"
            >
              {{ m.uid === auth.uid ? 'Tú' : m.sender || 'Jugador' }}
            </span>
            <span
              :class="[
                'text-[9px] font-mono',
                m.uid === auth.uid ? 'text-zinc-900/60' : 'text-zinc-500',
              ]"
            >
              {{ formatTime(m.sentAt) }}
            </span>
          </div>
          <p class="break-words">{{ m.text }}</p>
        </div>
      </div>
    </div>

    <!-- Respuestas rápidas de 1 toque (ideal en móvil) -->
    <div
      v-if="quickReplies.length"
      class="flex items-center gap-1.5 overflow-x-auto py-2 no-scrollbar shrink-0"
    >
      <button
        v-for="qr in quickReplies"
        :key="qr"
        type="button"
        @click="handleSend(qr)"
        class="shrink-0 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-cyan-400/50 hover:text-cyan-300 transition cursor-pointer"
      >
        {{ qr }}
      </button>
    </div>

    <!-- Caja de texto -->
    <form @submit.prevent="handleSend()" class="flex items-center gap-1.5 pt-1 shrink-0">
      <input
        v-model="draft"
        type="text"
        maxlength="220"
        :placeholder="placeholder"
        class="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
      />
      <button
        type="submit"
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-400 text-zinc-950 hover:bg-cyan-300 transition cursor-pointer"
        title="Enviar mensaje"
      >
        <Send class="h-3.5 w-3.5" />
      </button>
    </form>
  </div>
</template>
