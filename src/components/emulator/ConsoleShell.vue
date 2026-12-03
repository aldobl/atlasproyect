<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { resolveControlProfile, resolveShellTheme } from '../../services/coreMapper'

const props = defineProps({
  game: { type: Object, required: true },
  spacing: { type: String, default: 'wide' }, // 'normal' | 'wide'
  buttonSize: { type: String, default: 'comfort' }, // 'compact' | 'comfort' | 'large'
  opacity: { type: Number, default: 80 }, // 45 | 80 | 100 (en horizontal)
  haptics: { type: Boolean, default: true },
  showControls: { type: Boolean, default: true },
})

const emit = defineEmits(['input'])

const profile = computed(() => resolveControlProfile(props.game))
const themeId = computed(() => resolveShellTheme(props.game))
const isLandscape = ref(typeof window !== 'undefined' ? window.innerWidth > window.innerHeight : false)

function updateOrientation() {
  isLandscape.value = window.innerWidth > window.innerHeight
}

onMounted(() => window.addEventListener('resize', updateOrientation))
onUnmounted(() => window.removeEventListener('resize', updateOrientation))

const SHELL_STYLES = {
  gb: {
    brand: 'ATLAS BOY',
    deck: 'from-zinc-800 via-zinc-900 to-zinc-950 border-zinc-700/60',
    bezelBorder: 'border-zinc-700/80',
    accentBtn: 'bg-rose-600/90 border-rose-300/70 text-white shadow-rose-950/70',
    secondaryBtn: 'bg-rose-700/90 border-rose-400/60 text-white shadow-rose-950/70',
  },
  gba: {
    brand: 'ATLAS ADVANCE',
    deck: 'from-indigo-950 via-slate-900 to-zinc-950 border-indigo-500/40',
    bezelBorder: 'border-indigo-500/50',
    accentBtn: 'bg-indigo-500/90 border-indigo-200/70 text-white shadow-indigo-950/70',
    secondaryBtn: 'bg-slate-700/90 border-slate-300/60 text-white shadow-black/70',
  },
  nes: {
    brand: 'ATLAS NES',
    deck: 'from-zinc-900 via-zinc-950 to-black border-zinc-700/70',
    bezelBorder: 'border-red-500/40',
    accentBtn: 'bg-red-600/90 border-red-300/70 text-white shadow-red-950/70',
    secondaryBtn: 'bg-red-700/90 border-red-400/60 text-white shadow-red-950/70',
  },
  snes: {
    brand: 'SUPER ATLAS',
    deck: 'from-slate-800 via-zinc-900 to-zinc-950 border-purple-500/40',
    bezelBorder: 'border-purple-500/50',
    accentBtn: 'bg-purple-600/90 border-purple-200/70 text-white shadow-purple-950/70',
    secondaryBtn: 'bg-indigo-600/90 border-indigo-200/70 text-white shadow-indigo-950/70',
  },
  sega: {
    brand: 'ATLAS DRIVE',
    deck: 'from-zinc-900 via-black to-zinc-950 border-cyan-500/40',
    bezelBorder: 'border-cyan-500/50',
    accentBtn: 'bg-cyan-600/90 border-cyan-200/70 text-white shadow-cyan-950/70',
    secondaryBtn: 'bg-zinc-800/90 border-cyan-400/50 text-cyan-100 shadow-black/70',
  },
  psx: {
    brand: 'ATLAS STATION',
    deck: 'from-slate-800 via-zinc-900 to-zinc-950 border-sky-400/40',
    bezelBorder: 'border-sky-400/50',
    accentBtn: 'bg-sky-600/90 border-sky-200/70 text-white shadow-sky-950/70',
    secondaryBtn: 'bg-rose-600/90 border-rose-200/70 text-white shadow-rose-950/70',
  },
  arcade: {
    brand: 'ATLAS CABINET',
    deck: 'from-zinc-900 via-zinc-950 to-indigo-950/90 border-cyan-500/35',
    bezelBorder: 'border-cyan-500/45',
    accentBtn: 'bg-cyan-500/90 border-cyan-200/80 text-zinc-950 shadow-cyan-950/70',
    secondaryBtn: 'bg-fuchsia-600/90 border-fuchsia-300/70 text-white shadow-fuchsia-950/70',
  },
}

const theme = computed(() => SHELL_STYLES[themeId.value] || SHELL_STYLES.arcade)
const hasShoulders = computed(() => ['gba', '4btn', 'arcade6'].includes(profile.value))
const isArcade = computed(() => ['arcade4', 'arcade6'].includes(profile.value))
const selectLabel = computed(() => (isArcade.value ? 'COIN' : 'SELECT'))

// Clases dinámicas de tamaño para mayor comodidad en pulgares
const btnSizeCls = computed(() => {
  if (props.buttonSize === 'large') return 'h-16 w-16 text-xl'
  if (props.buttonSize === 'compact') return 'h-12 w-12 text-sm'
  return 'h-14 w-14 text-lg' // comfort (por defecto)
})

const dpadOuterCls = computed(() => {
  if (props.buttonSize === 'large') return 'h-40 w-40'
  if (props.buttonSize === 'compact') return 'h-32 w-32'
  return 'h-36 w-36'
})

const diamondBoxCls = computed(() => {
  const wide = props.spacing !== 'normal'
  if (props.buttonSize === 'large') return wide ? 'h-44 w-44' : 'h-40 w-40'
  if (props.buttonSize === 'compact') return wide ? 'h-34 w-34' : 'h-30 w-30'
  return wide ? 'h-40 w-40' : 'h-36 w-36'
})

const diamondBtnCls = computed(() => {
  if (props.buttonSize === 'large') return 'h-14 w-14 text-base'
  if (props.buttonSize === 'compact') return 'h-11 w-11 text-xs'
  return 'h-13 w-13 text-sm'
})

const actionLayout = computed(() => {
  switch (profile.value) {
    case '2btn':
    case 'gba':
      return {
        mode: 'two',
        buttons: [
          { idx: 0, label: 'B', cls: theme.value.secondaryBtn },
          { idx: 8, label: 'A', cls: theme.value.accentBtn },
        ],
      }
    case '3btn':
      return {
        mode: 'row3',
        buttons: [
          { idx: 1, label: 'A', cls: theme.value.secondaryBtn },
          { idx: 0, label: 'B', cls: theme.value.accentBtn },
          { idx: 8, label: 'C', cls: theme.value.secondaryBtn },
        ],
      }
    case 'arcade6':
      return {
        mode: 'grid6',
        buttons: [
          { idx: 1, label: 'LP', cls: 'bg-sky-600/90 border-sky-200/70 text-white' },
          { idx: 9, label: 'MP', cls: 'bg-amber-400/90 border-amber-100/80 text-zinc-950' },
          { idx: 10, label: 'HP', cls: 'bg-rose-600/90 border-rose-200/70 text-white' },
          { idx: 0, label: 'LK', cls: 'bg-emerald-600/90 border-emerald-200/70 text-white' },
          { idx: 8, label: 'MK', cls: 'bg-fuchsia-600/90 border-fuchsia-200/70 text-white' },
          { idx: 11, label: 'HK', cls: 'bg-indigo-600/90 border-indigo-200/70 text-white' },
        ],
      }
    case 'arcade4':
      return {
        mode: 'diamond4',
        buttons: {
          top: { idx: 9, label: '3', cls: 'bg-amber-400/90 border-amber-100/80 text-zinc-950' },
          left: { idx: 1, label: '1', cls: theme.value.accentBtn },
          right: { idx: 8, label: '4', cls: theme.value.secondaryBtn },
          bottom: { idx: 0, label: '2', cls: 'bg-emerald-500/90 border-emerald-200/80 text-zinc-950' },
        },
      }
    default:
      return {
        mode: 'diamond4',
        buttons: {
          top: { idx: 9, label: 'X', cls: 'bg-indigo-500/90 border-indigo-200/70 text-white' },
          left: { idx: 1, label: 'Y', cls: 'bg-emerald-600/90 border-emerald-200/70 text-white' },
          right: { idx: 8, label: 'A', cls: 'bg-rose-600/90 border-rose-200/70 text-white' },
          bottom: { idx: 0, label: 'B', cls: 'bg-amber-400/90 border-amber-100/80 text-zinc-950' },
        },
      }
  }
})

const pressedSet = ref(new Set())

function setButtonState(idx, pressed) {
  const currentlyPressed = pressedSet.value.has(idx)
  if (currentlyPressed === pressed) return

  const next = new Set(pressedSet.value)
  if (pressed) {
    next.add(idx)
    if (props.haptics && navigator.vibrate) navigator.vibrate(10)
  } else {
    next.delete(idx)
  }
  pressedSet.value = next
  emit('input', { index: idx, pressed })
}

function onBtnDown(idx, e) {
  e.preventDefault()
  e.currentTarget?.setPointerCapture?.(e.pointerId)
  setButtonState(idx, true)
}

function onBtnUp(idx, e) {
  e.preventDefault()
  setButtonState(idx, false)
}

// D-Pad 8 direcciones multi-touch con zona táctil amplia
const dpadRef = ref(null)
const activeDpadPointer = ref(null)

function updateDpadFromPoint(clientX, clientY) {
  const el = dpadRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const dx = (clientX - (rect.left + rect.width / 2)) / (rect.width / 2)
  const dy = (clientY - (rect.top + rect.height / 2)) / (rect.height / 2)
  const deadzone = 0.22

  setButtonState(4, dy < -deadzone)
  setButtonState(5, dy > deadzone)
  setButtonState(6, dx < -deadzone)
  setButtonState(7, dx > deadzone)
}

function releaseDpad() {
  activeDpadPointer.value = null
  setButtonState(4, false)
  setButtonState(5, false)
  setButtonState(6, false)
  setButtonState(7, false)
}

function onDpadDown(e) {
  e.preventDefault()
  activeDpadPointer.value = e.pointerId
  e.currentTarget?.setPointerCapture?.(e.pointerId)
  updateDpadFromPoint(e.clientX, e.clientY)
}

function onDpadMove(e) {
  if (activeDpadPointer.value !== e.pointerId) return
  e.preventDefault()
  updateDpadFromPoint(e.clientX, e.clientY)
}

function onDpadUp(e) {
  if (activeDpadPointer.value !== e.pointerId) return
  e.preventDefault()
  releaseDpad()
}
</script>

<template>
  <!-- ======================================================================= -->
  <!-- MODO HORIZONTAL: PANTALLA 100% ALTURA CENTRADA + CONTROLES FLOTANTES    -->
  <!-- Cero barras laterales opacas robando pantalla                           -->
  <!-- ======================================================================= -->
  <div
    v-if="isLandscape"
    class="relative flex h-full w-full items-center justify-center bg-black select-none touch-none overflow-hidden"
  >
    <!-- Pantalla al máximo de altura disponible -->
    <div :class="['relative h-full w-full flex items-center justify-center border-x', theme.bezelBorder]">
      <slot />
    </div>

    <!-- Controles flotantes ergonómicos sobre los costados naturales (opacity configurable) -->
    <template v-if="showControls">
      <!-- Lado izquierdo flotante: L + D-Pad + Select -->
      <div
        class="pointer-events-none absolute inset-y-0 left-0 z-10 flex flex-col items-start justify-between p-3 sm:p-4"
        :style="{ opacity: (opacity || 80) / 100 }"
      >
        <button
          v-if="hasShoulders"
          @pointerdown="onBtnDown(10, $event)"
          @pointerup="onBtnUp(10, $event)"
          @pointercancel="onBtnUp(10, $event)"
          :class="[
            'pointer-events-auto w-22 rounded-xl border py-2 text-xs font-black tracking-widest backdrop-blur-md transition',
            pressedSet.has(10) ? 'bg-cyan-400 text-zinc-950 border-cyan-100 scale-95' : 'bg-zinc-900/75 text-zinc-100 border-white/20',
          ]"
        >
          L
        </button>
        <div v-else class="h-6"></div>

        <!-- Cruceta 8 direcciones -->
        <div
          ref="dpadRef"
          @pointerdown="onDpadDown"
          @pointermove="onDpadMove"
          @pointerup="onDpadUp"
          @pointercancel="onDpadUp"
          :class="[
            'pointer-events-auto relative rounded-full bg-zinc-950/60 border border-white/15 backdrop-blur-sm flex items-center justify-center shadow-2xl',
            dpadOuterCls,
          ]"
        >
          <div class="pointer-events-none relative h-[82%] w-[82%]">
            <div :class="['absolute top-0 left-1/2 -translate-x-1/2 h-[36%] w-[33%] rounded-t-xl border border-white/25 transition flex items-start justify-center pt-1', pressedSet.has(4) ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800/90 text-zinc-400']">
              <span class="text-[9px] leading-none">▲</span>
            </div>
            <div :class="['absolute bottom-0 left-1/2 -translate-x-1/2 h-[36%] w-[33%] rounded-b-xl border border-white/25 transition flex items-end justify-center pb-1', pressedSet.has(5) ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800/90 text-zinc-400']">
              <span class="text-[9px] leading-none">▼</span>
            </div>
            <div :class="['absolute left-0 top-1/2 -translate-y-1/2 h-[33%] w-[36%] rounded-l-xl border border-white/25 transition flex items-center justify-start pl-1', pressedSet.has(6) ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800/90 text-zinc-400']">
              <span class="text-[9px] leading-none">◀</span>
            </div>
            <div :class="['absolute right-0 top-1/2 -translate-y-1/2 h-[33%] w-[36%] rounded-r-xl border border-white/25 transition flex items-center justify-end pr-1', pressedSet.has(7) ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800/90 text-zinc-400']">
              <span class="text-[9px] leading-none">▶</span>
            </div>
            <div class="absolute inset-1/2 -translate-x-1/2 -translate-y-1/2 h-[33%] w-[33%] bg-zinc-800/90 flex items-center justify-center">
              <div class="h-3.5 w-3.5 rounded-full bg-zinc-950/90"></div>
            </div>
          </div>
        </div>

        <button
          @pointerdown="onBtnDown(2, $event)"
          @pointerup="onBtnUp(2, $event)"
          @pointercancel="onBtnUp(2, $event)"
          :class="[
            'pointer-events-auto rounded-full border px-4 py-1.5 text-[10px] font-black tracking-widest uppercase backdrop-blur-md transition',
            pressedSet.has(2) ? 'bg-cyan-400 text-zinc-950 border-cyan-100 scale-95' : 'bg-zinc-900/75 text-zinc-200 border-white/20',
          ]"
        >
          {{ selectLabel }}
        </button>
      </div>

      <!-- Lado derecho flotante: R + Botones ergonómicos + Start -->
      <div
        class="pointer-events-none absolute inset-y-0 right-0 z-10 flex flex-col items-end justify-between p-3 sm:p-4"
        :style="{ opacity: (opacity || 80) / 100 }"
      >
        <button
          v-if="hasShoulders"
          @pointerdown="onBtnDown(11, $event)"
          @pointerup="onBtnUp(11, $event)"
          @pointercancel="onBtnUp(11, $event)"
          :class="[
            'pointer-events-auto w-22 rounded-xl border py-2 text-xs font-black tracking-widest backdrop-blur-md transition',
            pressedSet.has(11) ? 'bg-cyan-400 text-zinc-950 border-cyan-100 scale-95' : 'bg-zinc-900/75 text-zinc-100 border-white/20',
          ]"
        >
          R
        </button>
        <div v-else class="h-6"></div>

        <!-- Botones de acción -->
        <div class="pointer-events-auto flex items-center justify-center">
          <div
            v-if="actionLayout.mode === 'two'"
            :class="['flex items-center', spacing === 'wide' ? 'gap-6' : 'gap-3']"
          >
            <button
              @pointerdown="onBtnDown(actionLayout.buttons[0].idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons[0].idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons[0].idx, $event)"
              :class="['mt-9 flex items-center justify-center rounded-full border-2 font-black shadow-xl backdrop-blur-sm transition', btnSizeCls, actionLayout.buttons[0].cls, pressedSet.has(actionLayout.buttons[0].idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons[0].label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons[1].idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons[1].idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons[1].idx, $event)"
              :class="['-mt-9 flex items-center justify-center rounded-full border-2 font-black shadow-xl backdrop-blur-sm transition', btnSizeCls, actionLayout.buttons[1].cls, pressedSet.has(actionLayout.buttons[1].idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons[1].label }}
            </button>
          </div>

          <div
            v-else-if="actionLayout.mode === 'row3'"
            :class="['flex items-center', spacing === 'wide' ? 'gap-3.5' : 'gap-2']"
          >
            <button
              v-for="(btn, i) in actionLayout.buttons"
              :key="btn.idx"
              @pointerdown="onBtnDown(btn.idx, $event)"
              @pointerup="onBtnUp(btn.idx, $event)"
              @pointercancel="onBtnUp(btn.idx, $event)"
              :class="['flex items-center justify-center rounded-full border-2 font-black shadow-xl backdrop-blur-sm transition', diamondBtnCls, i === 0 ? 'mt-8' : i === 2 ? '-mt-8' : '', btn.cls, pressedSet.has(btn.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ btn.label }}
            </button>
          </div>

          <div v-else-if="actionLayout.mode === 'grid6'" class="grid grid-cols-3 gap-2.5">
            <button
              v-for="btn in actionLayout.buttons"
              :key="btn.idx"
              @pointerdown="onBtnDown(btn.idx, $event)"
              @pointerup="onBtnUp(btn.idx, $event)"
              @pointercancel="onBtnUp(btn.idx, $event)"
              :class="['flex h-12 w-12 items-center justify-center rounded-full border-2 text-xs font-black shadow-xl backdrop-blur-sm transition', btn.cls, pressedSet.has(btn.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ btn.label }}
            </button>
          </div>

          <div v-else :class="['relative', diamondBoxCls]">
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.top.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.top.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.top.idx, $event)"
              :class="['absolute top-0 left-1/2 -translate-x-1/2 flex items-center justify-center rounded-full border-2 font-black shadow-xl backdrop-blur-sm transition', diamondBtnCls, actionLayout.buttons.top.cls, pressedSet.has(actionLayout.buttons.top.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.top.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.left.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.left.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.left.idx, $event)"
              :class="['absolute left-0 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border-2 font-black shadow-xl backdrop-blur-sm transition', diamondBtnCls, actionLayout.buttons.left.cls, pressedSet.has(actionLayout.buttons.left.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.left.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.right.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.right.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.right.idx, $event)"
              :class="['absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border-2 font-black shadow-xl backdrop-blur-sm transition', diamondBtnCls, actionLayout.buttons.right.cls, pressedSet.has(actionLayout.buttons.right.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.right.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.bottom.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.bottom.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.bottom.idx, $event)"
              :class="['absolute bottom-0 left-1/2 -translate-x-1/2 flex items-center justify-center rounded-full border-2 font-black shadow-xl backdrop-blur-sm transition', diamondBtnCls, actionLayout.buttons.bottom.cls, pressedSet.has(actionLayout.buttons.bottom.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.bottom.label }}
            </button>
          </div>
        </div>

        <button
          @pointerdown="onBtnDown(3, $event)"
          @pointerup="onBtnUp(3, $event)"
          @pointercancel="onBtnUp(3, $event)"
          :class="[
            'pointer-events-auto rounded-full border px-4 py-1.5 text-[10px] font-black tracking-widest uppercase backdrop-blur-md transition',
            pressedSet.has(3) ? 'bg-cyan-400 text-zinc-950 border-cyan-100 scale-95' : 'bg-zinc-900/75 text-zinc-200 border-white/20',
          ]"
        >
          START
        </button>
      </div>
    </template>
  </div>

  <!-- ======================================================================= -->
  <!-- MODO VERTICAL: PANTALLA EDGE-TO-EDGE CENTRADA + DECK ERGONÓMICO ABAJO   -->
  <!-- Sin barra POWER ni marcos gruesos que desperdicien espacio              -->
  <!-- ======================================================================= -->
  <div
    v-else
    class="flex h-full w-full flex-col bg-black select-none touch-none overflow-hidden"
  >
    <!-- Pantalla de juego centrada con máximo ancho/alto disponible -->
    <div :class="['relative flex-1 min-h-0 w-full flex items-center justify-center bg-black border-b', theme.bezelBorder]">
      <slot />
    </div>

    <!-- Deck inferior de carcasa ergonómica -->
    <div
      v-if="showControls"
      :class="['w-full shrink-0 bg-gradient-to-b border-t px-3 pt-2.5 pb-4 space-y-2.5', theme.deck]"
    >
      <!-- Fila compacta L / Marca sutil / R (cero espacio desperdiciado) -->
      <div class="mx-auto flex max-w-md items-center justify-between gap-2 px-1">
        <button
          v-if="hasShoulders"
          @pointerdown="onBtnDown(10, $event)"
          @pointerup="onBtnUp(10, $event)"
          @pointercancel="onBtnUp(10, $event)"
          :class="[
            'w-24 rounded-xl border py-1.5 text-xs font-black tracking-widest transition',
            pressedSet.has(10) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-900/80 text-zinc-200 border-zinc-600/80',
          ]"
        >
          L
        </button>
        <div v-else class="w-12"></div>

        <span class="text-[10px] font-black italic tracking-[0.22em] text-zinc-500 uppercase">
          {{ theme.brand }}
        </span>

        <button
          v-if="hasShoulders"
          @pointerdown="onBtnDown(11, $event)"
          @pointerup="onBtnUp(11, $event)"
          @pointercancel="onBtnUp(11, $event)"
          :class="[
            'w-24 rounded-xl border py-1.5 text-xs font-black tracking-widest transition',
            pressedSet.has(11) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-900/80 text-zinc-200 border-zinc-600/80',
          ]"
        >
          R
        </button>
        <div v-else class="w-12"></div>
      </div>

      <!-- Zona principal de pulgares: Cruceta izquierda + Botones derecha amplios -->
      <div class="mx-auto flex max-w-md items-center justify-between px-1 py-1">
        <!-- D-Pad ergonómico -->
        <div
          ref="dpadRef"
          @pointerdown="onDpadDown"
          @pointermove="onDpadMove"
          @pointerup="onDpadUp"
          @pointercancel="onDpadUp"
          :class="[
            'relative rounded-full bg-black/45 border border-white/10 flex items-center justify-center shadow-inner',
            dpadOuterCls,
          ]"
        >
          <div class="pointer-events-none relative h-[84%] w-[84%]">
            <div :class="['absolute top-0 left-1/2 -translate-x-1/2 h-[36%] w-[33%] rounded-t-xl border border-zinc-600 transition flex items-start justify-center pt-1', pressedSet.has(4) ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-zinc-500']">
              <span class="text-[9px] leading-none">▲</span>
            </div>
            <div :class="['absolute bottom-0 left-1/2 -translate-x-1/2 h-[36%] w-[33%] rounded-b-xl border border-zinc-600 transition flex items-end justify-center pb-1', pressedSet.has(5) ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-zinc-500']">
              <span class="text-[9px] leading-none">▼</span>
            </div>
            <div :class="['absolute left-0 top-1/2 -translate-y-1/2 h-[33%] w-[36%] rounded-l-xl border border-zinc-600 transition flex items-center justify-start pl-1', pressedSet.has(6) ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-zinc-500']">
              <span class="text-[9px] leading-none">◀</span>
            </div>
            <div :class="['absolute right-0 top-1/2 -translate-y-1/2 h-[33%] w-[36%] rounded-r-xl border border-zinc-600 transition flex items-center justify-end pr-1', pressedSet.has(7) ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-zinc-500']">
              <span class="text-[9px] leading-none">▶</span>
            </div>
            <div class="absolute inset-1/2 -translate-x-1/2 -translate-y-1/2 h-[33%] w-[33%] bg-zinc-800 flex items-center justify-center">
              <div class="h-4 w-4 rounded-full bg-zinc-900/90"></div>
            </div>
          </div>
        </div>

        <!-- Botones de acción en arco natural del pulgar -->
        <div class="flex items-center justify-center">
          <div
            v-if="actionLayout.mode === 'two'"
            :class="['flex items-center', spacing === 'wide' ? 'gap-6' : 'gap-3']"
          >
            <button
              @pointerdown="onBtnDown(actionLayout.buttons[0].idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons[0].idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons[0].idx, $event)"
              :class="['mt-10 flex items-center justify-center rounded-full border-2 font-black shadow-xl transition', btnSizeCls, actionLayout.buttons[0].cls, pressedSet.has(actionLayout.buttons[0].idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons[0].label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons[1].idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons[1].idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons[1].idx, $event)"
              :class="['-mt-10 flex items-center justify-center rounded-full border-2 font-black shadow-xl transition', btnSizeCls, actionLayout.buttons[1].cls, pressedSet.has(actionLayout.buttons[1].idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons[1].label }}
            </button>
          </div>

          <div
            v-else-if="actionLayout.mode === 'row3'"
            :class="['flex items-center', spacing === 'wide' ? 'gap-3.5' : 'gap-2']"
          >
            <button
              v-for="(btn, i) in actionLayout.buttons"
              :key="btn.idx"
              @pointerdown="onBtnDown(btn.idx, $event)"
              @pointerup="onBtnUp(btn.idx, $event)"
              @pointercancel="onBtnUp(btn.idx, $event)"
              :class="['flex items-center justify-center rounded-full border-2 font-black shadow-xl transition', diamondBtnCls, i === 0 ? 'mt-8' : i === 2 ? '-mt-8' : '', btn.cls, pressedSet.has(btn.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ btn.label }}
            </button>
          </div>

          <div v-else-if="actionLayout.mode === 'grid6'" class="grid grid-cols-3 gap-2.5">
            <button
              v-for="btn in actionLayout.buttons"
              :key="btn.idx"
              @pointerdown="onBtnDown(btn.idx, $event)"
              @pointerup="onBtnUp(btn.idx, $event)"
              @pointercancel="onBtnUp(btn.idx, $event)"
              :class="['flex h-12 w-12 items-center justify-center rounded-full border-2 text-xs font-black shadow-xl transition', btn.cls, pressedSet.has(btn.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ btn.label }}
            </button>
          </div>

          <div v-else :class="['relative', diamondBoxCls]">
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.top.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.top.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.top.idx, $event)"
              :class="['absolute top-0 left-1/2 -translate-x-1/2 flex items-center justify-center rounded-full border-2 font-black shadow-xl transition', diamondBtnCls, actionLayout.buttons.top.cls, pressedSet.has(actionLayout.buttons.top.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.top.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.left.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.left.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.left.idx, $event)"
              :class="['absolute left-0 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border-2 font-black shadow-xl transition', diamondBtnCls, actionLayout.buttons.left.cls, pressedSet.has(actionLayout.buttons.left.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.left.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.right.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.right.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.right.idx, $event)"
              :class="['absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border-2 font-black shadow-xl transition', diamondBtnCls, actionLayout.buttons.right.cls, pressedSet.has(actionLayout.buttons.right.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.right.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.bottom.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.bottom.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.bottom.idx, $event)"
              :class="['absolute bottom-0 left-1/2 -translate-x-1/2 flex items-center justify-center rounded-full border-2 font-black shadow-xl transition', diamondBtnCls, actionLayout.buttons.bottom.cls, pressedSet.has(actionLayout.buttons.bottom.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.bottom.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- SELECT / START compactos -->
      <div class="mx-auto flex max-w-md items-center justify-center gap-8 pt-0.5">
        <button
          @pointerdown="onBtnDown(2, $event)"
          @pointerup="onBtnUp(2, $event)"
          @pointercancel="onBtnUp(2, $event)"
          :class="[
            'rounded-full border px-6 py-1.5 text-[10px] font-black tracking-widest uppercase transition',
            pressedSet.has(2) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-900/90 text-zinc-300 border-zinc-600/80',
          ]"
        >
          {{ selectLabel }}
        </button>
        <button
          @pointerdown="onBtnDown(3, $event)"
          @pointerup="onBtnUp(3, $event)"
          @pointercancel="onBtnUp(3, $event)"
          :class="[
            'rounded-full border px-6 py-1.5 text-[10px] font-black tracking-widest uppercase transition',
            pressedSet.has(3) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-900/90 text-zinc-300 border-zinc-600/80',
          ]"
        >
          START
        </button>
      </div>
    </div>
  </div>
</template>
