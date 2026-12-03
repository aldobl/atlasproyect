<script setup>
import { ref } from 'vue'
import { X, Mail, Lock, User, LogIn, UserPlus, AlertTriangle, CheckCircle2 } from 'lucide-vue-next'
import { useAuthStore } from '../../stores/authStore'

const emit = defineEmits(['close'])
const auth = useAuthStore()

const mode = ref('login') // 'login' | 'register'
const email = ref('')
const password = ref('')
const name = ref('')
const localErr = ref('')

async function handleGoogle() {
  localErr.value = ''
  try {
    await auth.signInGoogle()
    emit('close')
  } catch (err) {
    localErr.value = err.message
  }
}

async function handleSubmit() {
  localErr.value = ''
  try {
    if (mode.value === 'login') {
      await auth.signInEmail(email.value.trim(), password.value)
    } else {
      await auth.signUpEmail(email.value.trim(), password.value, name.value.trim())
    }
    emit('close')
  } catch (err) {
    localErr.value = err.message
  }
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
          <LogIn v-if="mode === 'login'" class="h-5 w-5 text-fuchsia-400" />
          <UserPlus v-else class="h-5 w-5 text-cyan-400" />
          {{ mode === 'login' ? 'Iniciar Sesión en AtlasProyect' : 'Crear Cuenta de Jugador' }}
        </h2>
        <button @click="emit('close')" class="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <!-- Aviso si Firebase aún no tiene credenciales -->
      <div
        v-if="!auth.firebaseReady"
        class="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2 text-xs text-amber-200"
      >
        <p class="font-bold flex items-center gap-1.5 text-amber-300">
          <AlertTriangle class="h-4 w-4" /> Falta conectar tu proyecto Firebase
        </p>
        <p class="leading-relaxed">
          Pega tus credenciales de Firebase Web en <code class="text-white">src/config/firebaseConfig.js</code> (o como variables <code class="text-white">VITE_FIREBASE_*</code> en GitHub Actions) y activa <strong>Authentication (Google / Correo)</strong> y <strong>Realtime Database</strong>.
        </p>
      </div>

      <template v-else>
        <p class="text-xs text-zinc-400 leading-relaxed">
          Al iniciar sesión, tus favoritos, historial y <strong>partidas guardadas rápidas</strong> se sincronizan automáticamente entre celular y PC.
        </p>

        <!-- Botón Google -->
        <button
          @click="handleGoogle"
          :disabled="auth.loading"
          class="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white py-2.5 text-sm font-bold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 transition cursor-pointer"
        >
          <CheckCircle2 class="h-4 w-4 text-emerald-600" />
          Continuar con Google
        </button>

        <div class="flex items-center gap-3 text-[11px] text-zinc-500">
          <span class="h-px flex-1 bg-zinc-800"></span>
          o con correo electrónico
          <span class="h-px flex-1 bg-zinc-800"></span>
        </div>

        <!-- Formulario Correo / Clave -->
        <form @submit.prevent="handleSubmit" class="space-y-3">
          <div v-if="mode === 'register'" class="relative">
            <User class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              v-model="name"
              type="text"
              placeholder="Tu Nickname Arcade"
              required
              class="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div class="relative">
            <Mail class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              v-model="email"
              type="email"
              placeholder="correo@ejemplo.com"
              required
              class="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div class="relative">
            <Lock class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              v-model="password"
              type="password"
              minlength="6"
              placeholder="Contraseña (mín. 6 caracteres)"
              required
              class="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <p v-if="localErr" class="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
            {{ localErr }}
          </p>

          <button
            type="submit"
            :disabled="auth.loading"
            class="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 py-2.5 text-sm font-black text-zinc-950 hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
          >
            {{ auth.loading ? 'Conectando...' : mode === 'login' ? 'Entrar' : 'Crear cuenta' }}
          </button>
        </form>

        <div class="text-center text-xs text-zinc-400">
          <button
            v-if="mode === 'login'"
            @click="mode = 'register'; localErr = ''"
            class="hover:text-cyan-300 underline cursor-pointer"
          >
            ¿No tienes cuenta? Regístrate gratis
          </button>
          <button
            v-else
            @click="mode = 'login'; localErr = ''"
            class="hover:text-cyan-300 underline cursor-pointer"
          >
            ¿Ya tienes cuenta? Inicia sesión
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
