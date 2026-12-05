<script setup>
import { ref } from 'vue'
import {
  Lock,
  LogIn,
  Upload,
  Clock,
  Send,
  ShieldAlert,
  LogOut,
  CheckCircle2,
  Sparkles,
} from 'lucide-vue-next'
import { useAuthStore } from '../../stores/authStore'
import BrandLogo from '../layout/BrandLogo.vue'

const emit = defineEmits(['open-auth', 'open-import'])
const auth = useAuthStore()

const requestNote = ref('')
const sentNotice = ref('')
const errNotice = ref('')

async function handleSendRequest() {
  sentNotice.value = ''
  errNotice.value = ''
  try {
    const rec = await auth.requestAccess(requestNote.value)
    if (rec.status === 'approved') {
      sentNotice.value = '¡Tu correo ya estaba autorizado! Cargando catálogo...'
    } else {
      sentNotice.value = 'Solicitud enviada. Cuando el Administrador te apruebe, el catálogo aparecerá aquí solo.'
    }
    requestNote.value = ''
  } catch (err) {
    errNotice.value = err.message
  }
}
</script>

<template>
  <section class="relative overflow-hidden rounded-3xl border border-zinc-800/90 bg-gradient-to-br from-zinc-900 via-zinc-950 to-indigo-950/40 p-6 sm:p-10">
    <!-- 0. Firebase aún sin configurar -->
    <div v-if="!auth.firebaseReady" class="max-w-2xl space-y-4">
      <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
        <ShieldAlert class="h-3.5 w-3.5" /> Configuración pendiente
      </span>
      <h1 class="text-2xl sm:text-4xl font-black text-white">Conecta Firebase para activar AtlasProyect</h1>
      <p class="text-sm text-zinc-400 leading-relaxed">
        Completa tus 7 claves y tu correo de Administrador en <code class="text-cyan-300">src/config/firebaseConfig.js</code> para habilitar el acceso privado por correo, la aprobación de usuarios y el catálogo automático.
      </p>
      <button
        @click="emit('open-import')"
        class="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-black text-zinc-950 hover:bg-cyan-400 transition cursor-pointer"
      >
        <Upload class="h-4 w-4" /> Probar con una ROM local
      </button>
    </div>

    <!-- 1. Invitado (no ha iniciado sesión) -->
    <div v-else-if="!auth.isLoggedIn" class="max-w-2xl space-y-5">
      <div class="flex flex-wrap items-center gap-3">
        <BrandLogo size-class="h-12 w-12" rounded-class="rounded-2xl" />
        <span class="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/15 px-3 py-1 text-xs font-bold text-cyan-300 uppercase tracking-wider">
          <Lock class="h-3.5 w-3.5" /> Salón Privado
        </span>
        <span class="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-400">
          Modo Invitado
        </span>
      </div>

      <h1 class="text-3xl sm:text-5xl font-black tracking-tight text-white">
        Bienvenido a ATLAS<span class="text-cyan-400">PROYECT</span>
      </h1>

      <p class="text-sm sm:text-base text-zinc-300 leading-relaxed">
        El catálogo en la nube y el guardado sincronizado son exclusivos para jugadores registrados y autorizados. Inicia sesión con Google o correo para entrar si ya fuiste invitado, o envía una solicitud de acceso al administrador.
      </p>

      <div class="flex flex-wrap items-center gap-3 pt-1">
        <button
          @click="emit('open-auth')"
          class="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 px-6 py-3 text-sm font-black text-zinc-950 hover:opacity-90 transition shadow-lg shadow-cyan-500/20 cursor-pointer"
        >
          <LogIn class="h-5 w-5" /> Iniciar Sesión / Unirme
        </button>

        <button
          @click="emit('open-import')"
          class="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/80 px-5 py-3 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
        >
          <Upload class="h-4 w-4 text-cyan-400" /> Jugar mi propia ROM local
        </button>
      </div>
    </div>

    <!-- 2. Usuario registrado que aún no envía solicitud -->
    <div v-else-if="auth.accessStatus === 'unrequested'" class="max-w-xl space-y-4">
      <span class="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-500/40 bg-fuchsia-500/15 px-3 py-1 text-xs font-bold text-fuchsia-300">
        <Sparkles class="h-3.5 w-3.5" /> Cuenta registrada · Falta autorización
      </span>

      <h1 class="text-2xl sm:text-4xl font-black text-white">
        ¡Hola, {{ auth.displayName }}!
      </h1>

      <p class="text-sm text-zinc-300 leading-relaxed">
        Tu correo <strong class="text-cyan-300">{{ auth.email }}</strong> todavía no figura en la lista de jugadores autorizados. Envía una solicitud rápida para que el Administrador te dé acceso al salón.
      </p>

      <form @submit.prevent="handleSendRequest" class="space-y-3 pt-1">
        <input
          v-model="requestNote"
          type="text"
          maxlength="120"
          placeholder="Mensaje opcional para el Admin (ej: Hola, soy Matías)"
          class="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 focus:outline-none"
        />

        <div class="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            :disabled="auth.loading"
            class="flex items-center gap-2 rounded-xl bg-cyan-400 px-6 py-2.5 text-sm font-black text-zinc-950 hover:bg-cyan-300 disabled:opacity-50 transition cursor-pointer"
          >
            <Send class="h-4 w-4" />
            {{ auth.loading ? 'Enviando...' : 'Solicitar Acceso al Salón' }}
          </button>

          <button
            type="button"
            @click="emit('open-import')"
            class="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
          >
            <Upload class="h-4 w-4 text-cyan-400" /> Jugar ROM local
          </button>
        </div>
      </form>

      <p v-if="errNotice" class="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
        {{ errNotice }}
      </p>
    </div>

    <!-- 3. Solicitud enviada y en revisión -->
    <div v-else-if="auth.accessStatus === 'pending'" class="max-w-xl space-y-4">
      <span class="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
        <Clock class="h-3.5 w-3.5" /> Solicitud en Revisión
      </span>

      <h1 class="text-2xl sm:text-4xl font-black text-white">
        Tu solicitud está pendiente
      </h1>

      <p class="text-sm text-zinc-300 leading-relaxed">
        Recibimos la solicitud de <strong class="text-cyan-300">{{ auth.email }}</strong>. Apenas el Administrador apruebe tu cuenta, esta pantalla se desbloqueará automáticamente con todo el catálogo.
      </p>

      <p v-if="sentNotice" class="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
        <CheckCircle2 class="h-4 w-4 shrink-0" /> {{ sentNotice }}
      </p>

      <div class="flex flex-wrap items-center gap-3 pt-1">
        <button
          @click="emit('open-import')"
          class="flex items-center gap-2 rounded-xl bg-zinc-800 px-5 py-2.5 text-xs font-bold text-white hover:bg-zinc-700 transition cursor-pointer"
        >
          <Upload class="h-4 w-4 text-cyan-400" /> Jugar mi ROM local mientras espero
        </button>
        <button
          @click="auth.signOut()"
          class="flex items-center gap-1.5 rounded-xl border border-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-400 hover:text-red-300 cursor-pointer"
        >
          <LogOut class="h-3.5 w-3.5" /> Cerrar sesión
        </button>
      </div>
    </div>

    <!-- 4. Acceso rechazado o revocado -->
    <div v-else-if="auth.accessStatus === 'rejected'" class="max-w-xl space-y-4">
      <span class="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/15 px-3 py-1 text-xs font-bold text-red-300">
        <ShieldAlert class="h-3.5 w-3.5" /> Acceso Restringido
      </span>

      <h1 class="text-2xl sm:text-3xl font-black text-white">
        Tu cuenta no tiene acceso activo
      </h1>

      <p class="text-sm text-zinc-400 leading-relaxed">
        El acceso para <strong class="text-zinc-200">{{ auth.email }}</strong> fue rechazado o revocado por el Administrador. Si crees que es un error, puedes volver a enviar una solicitud o cargar tus propias ROMs en modo local.
      </p>

      <div class="flex flex-wrap items-center gap-3">
        <button
          @click="handleSendRequest"
          :disabled="auth.loading"
          class="flex items-center gap-2 rounded-xl bg-zinc-800 px-5 py-2.5 text-xs font-bold text-cyan-300 hover:bg-zinc-700 cursor-pointer"
        >
          <Send class="h-3.5 w-3.5" /> Reenviar solicitud
        </button>
        <button
          @click="emit('open-import')"
          class="flex items-center gap-1.5 rounded-xl border border-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
        >
          <Upload class="h-4 w-4 text-cyan-400" /> Jugar ROM local
        </button>
        <button
          @click="auth.signOut()"
          class="flex items-center gap-1.5 rounded-xl border border-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-400 hover:text-red-300 cursor-pointer"
        >
          <LogOut class="h-3.5 w-3.5" /> Salir
        </button>
      </div>
    </div>
  </section>
</template>
