<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { resolveControlProfile, resolveShellTheme } from '../../services/coreMapper'

const props = defineProps({
  game: { type: Object, required: true },
  spacing: { type: String, default: 'wide' }, // 'normal' | 'wide'
  haptics: { type: Boolean, default: true },
  showControls: { type: Boolean, default: true },
})

const emit = defineEmits(['input'])

// RetroArch Joypad Indices usados por EmulatorJS simulateInput(0, idx, val)
// 0=B, 1=Y, 2=Select/Coin, 3=Start, 4=Up, 5=Down, 6=Left, 7=Right, 8=A, 9=X, 10=L1, 11=R1, 12=L2, 13=R2

const profile = computed(() => resolveControlProfile(props.game))
const themeId = computed(() => resolveShellTheme(props.game))
const isLandscape = ref(typeof window !== 'undefined' ? window.innerWidth > window.innerHeight : false)

function updateOrientation() {
  isLandscape.value = window.innerWidth > window.innerHeight
}

onMounted(() => {
  window.addEventListener('resize', updateOrientation)
})
onUnmounted(() => {
  window.removeEventListener('resize', updateOrientation)
})

const SHELL_STYLES = {
  gb: {
    brand: 'ATLAS BOY',
    body: 'from-zinc-700 via-zinc-800 to-zinc-900 border-zinc-600/60',
    bezel: 'bg-zinc-900 border-zinc-700',
    led: 'bg-red-500 shadow-[0_0_8px_#ef4444]',
    accentBtn: 'bg-rose-700 border-rose-500/70 text-white active:bg-rose-500',
    secondaryBtn: 'bg-rose-800 border-rose-500/60 text-white active:bg-rose-600',
  },
  gba: {
    brand: 'ATLAS ADVANCE',
    body: 'from-indigo-800 via-indigo-900 to-slate-950 border-indigo-500/50',
    bezel: 'bg-zinc-950 border-indigo-500/40',
    led: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
    accentBtn: 'bg-zinc-700 border-zinc-400/50 text-white active:bg-cyan-400 active:text-zinc-950',
    secondaryBtn: 'bg-zinc-700 border-zinc-400/50 text-white active:bg-fuchsia-400 active:text-zinc-950',
  },
  nes: {
    brand: 'ATLAS NES',
    body: 'from-zinc-800 via-zinc-900 to-black border-zinc-700/80',
    bezel: 'bg-black border-zinc-700',
    led: 'bg-red-500 shadow-[0_0_8px_#ef4444]',
    accentBtn: 'bg-red-600 border-red-400/70 text-white active:bg-red-400',
    secondaryBtn: 'bg-red-700 border-red-400/60 text-white active:bg-red-500',
  },
  snes: {
    brand: 'SUPER ATLAS',
    body: 'from-slate-700 via-zinc-800 to-zinc-900 border-purple-400/40',
    bezel: 'bg-zinc-950 border-purple-500/40',
    led: 'bg-purple-400 shadow-[0_0_8px_#c084fc]',
    accentBtn: 'bg-purple-600 border-purple-300/60 text-white active:bg-purple-400',
    secondaryBtn: 'bg-indigo-500 border-indigo-300/60 text-white active:bg-indigo-400',
  },
  sega: {
    brand: 'ATLAS DRIVE',
    body: 'from-zinc-900 via-black to-zinc-950 border-cyan-500/40',
    bezel: 'bg-black border-cyan-500/30',
    led: 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]',
    accentBtn: 'bg-zinc-800 border-cyan-400/50 text-cyan-200 active:bg-cyan-400 active:text-zinc-950',
    secondaryBtn: 'bg-zinc-800 border-zinc-500/50 text-white active:bg-cyan-300 active:text-zinc-950',
  },
  psx: {
    brand: 'ATLAS STATION',
    body: 'from-zinc-700 via-slate-800 to-zinc-900 border-sky-400/40',
    bezel: 'bg-black border-sky-400/40',
    led: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
    accentBtn: 'bg-zinc-800 border-sky-400/50 text-sky-200 active:bg-sky-400 active:text-zinc-950',
    secondaryBtn: 'bg-zinc-800 border-rose-400/50 text-rose-200 active:bg-rose-400 active:text-zinc-950',
  },
  arcade: {
    brand: 'ATLAS CABINET',
    body: 'from-zinc-900 via-zinc-950 to-indigo-950 border-cyan-500/40',
    bezel: 'bg-black border-cyan-500/40',
    led: 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]',
    accentBtn: 'bg-cyan-600 border-cyan-300/60 text-white active:bg-cyan-300 active:text-zinc-950',
    secondaryBtn: 'bg-fuchsia-600 border-fuchsia-300/60 text-white active:bg-fuchsia-300 active:text-zinc-950',
  },
}

const theme = computed(() => SHELL_STYLES[themeId.value] || SHELL_STYLES.arcade)

const hasShoulders = computed(() => ['gba', '4btn', 'arcade6'].includes(profile.value))
const isArcade = computed(() => ['arcade4', 'arcade6'].includes(profile.value))
const selectLabel = computed(() => (isArcade.value ? 'COIN' : 'SELECT'))

// Botones de acción según perfil (oculta automáticamente botones innecesarios)
const actionLayout = computed(() => {
  switch (profile.value) {
    case '2btn':
    case 'gba':
      return {
        mode: 'two', // B y A inclinados y bien separados
        buttons: [
          { idx: 0, label: 'B', cls: theme.value.secondaryBtn },
          { idx: 8, label: 'A', cls: theme.value.accentBtn },
        ],
      }
    case '3btn':
      return {
        mode: 'row3', // A, B, C en arco Sega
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
          { idx: 1, label: 'LP', cls: 'bg-sky-600 border-sky-300/60 text-white' },
          { idx: 9, label: 'MP', cls: 'bg-amber-500 border-amber-200/70 text-zinc-950' },
          { idx: 10, label: 'HP', cls: 'bg-rose-600 border-rose-300/60 text-white' },
          { idx: 0, label: 'LK', cls: 'bg-emerald-600 border-emerald-300/60 text-white' },
          { idx: 8, label: 'MK', cls: 'bg-fuchsia-600 border-fuchsia-300/60 text-white' },
          { idx: 11, label: 'HK', cls: 'bg-indigo-600 border-indigo-300/60 text-white' },
        ],
      }
    case 'arcade4':
      return {
        mode: 'diamond4',
        buttons: {
          top: { idx: 9, label: '3', cls: 'bg-amber-500 border-amber-200/70 text-zinc-950' },
          left: { idx: 1, label: '1', cls: theme.value.accentBtn },
          right: { idx: 8, label: '4', cls: theme.value.secondaryBtn },
          bottom: { idx: 0, label: '2', cls: 'bg-emerald-500 border-emerald-200/70 text-zinc-950' },
        },
      }
    default: // '4btn' SNES / PS1
      return {
        mode: 'diamond4',
        buttons: {
          top: { idx: 9, label: 'X', cls: 'bg-indigo-500 border-indigo-300/60 text-white' },
          left: { idx: 1, label: 'Y', cls: 'bg-emerald-600 border-emerald-300/60 text-white' },
          right: { idx: 8, label: 'A', cls: 'bg-rose-600 border-rose-300/60 text-white' },
          bottom: { idx: 0, label: 'B', cls: 'bg-amber-500 border-amber-200/70 text-zinc-950' },
        },
      }
  }
})

// Estado visual de botones presionados
const pressedSet = ref(new Set())

function setButtonState(idx, pressed) {
  const currentlyPressed = pressedSet.value.has(idx)
  if (currentlyPressed === pressed) return

  const next = new Set(pressedSet.value)
  if (pressed) {
    next.add(idx)
    if (props.haptics && navigator.vibrate) {
      navigator.vibrate(10)
    }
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

// D-Pad 8 direcciones con arrastre continuo multi-touch
const dpadRef = ref(null)
const activeDpadPointer = ref(null)

function updateDpadFromPoint(clientX, clientY) {
  const el = dpadRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const dx = (clientX - (rect.left + rect.width / 2)) / (rect.width / 2)
  const dy = (clientY - (rect.top + rect.height / 2)) / (rect.height / 2)
  const deadzone = 0.24

  setButtonState(4, dy < -deadzone) // Up
  setButtonState(5, dy > deadzone)  // Down
  setButtonState(6, dx < -deadzone) // Left
  setButtonState(7, dx > deadzone)  // Right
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
  <!-- Carcasa responsiva: Vertical (Consola Portátil) / Horizontal (Mandos a los lados) -->
  <div
    :class="[
      'flex h-full w-full select-none touch-none overflow-hidden bg-gradient-to-b border transition-all',
      theme.body,
      showControls && isLandscape ? 'flex-row items-center justify-between px-2 py-1.5 gap-2' : 'flex-col items-center justify-between p-2 sm:p-3 gap-2',
    ]"
  >
    <!-- LADO IZQUIERDO EN HORIZONTAL (L + D-Pad + Select) -->
    <div
      v-if="showControls && isLandscape"
      class="flex flex-col items-center justify-between h-full w-40 sm:w-48 shrink-0 py-2"
    >
      <button
        v-if="hasShoulders"
        @pointerdown="onBtnDown(10, $event)"
        @pointerup="onBtnUp(10, $event)"
        @pointercancel="onBtnUp(10, $event)"
        :class="[
          'w-24 rounded-t-2xl rounded-b-lg border py-2 text-xs font-black tracking-widest transition',
          pressedSet.has(10) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-800/90 text-zinc-200 border-zinc-600 shadow-inner',
        ]"
      >
        L
      </button>
      <div v-else class="h-8"></div>

      <!-- D-Pad táctil 8 vías -->
      <div
        ref="dpadRef"
        @pointerdown="onDpadDown"
        @pointermove="onDpadMove"
        @pointerup="onDpadUp"
        @pointercancel="onDpadUp"
        class="relative h-34 w-34 rounded-full bg-black/35 border border-white/10 flex items-center justify-center shadow-inner"
      >
        <div class="pointer-events-none relative h-28 w-28">
          <div :class="['absolute top-0 left-1/2 -translate-x-1/2 h-10 w-9 rounded-t-lg border border-zinc-600 transition', pressedSet.has(4) ? 'bg-cyan-400' : 'bg-zinc-800']"></div>
          <div :class="['absolute bottom-0 left-1/2 -translate-x-1/2 h-10 w-9 rounded-b-lg border border-zinc-600 transition', pressedSet.has(5) ? 'bg-cyan-400' : 'bg-zinc-800']"></div>
          <div :class="['absolute left-0 top-1/2 -translate-y-1/2 h-9 w-10 rounded-l-lg border border-zinc-600 transition', pressedSet.has(6) ? 'bg-cyan-400' : 'bg-zinc-800']"></div>
          <div :class="['absolute right-0 top-1/2 -translate-y-1/2 h-9 w-10 rounded-r-lg border border-zinc-600 transition', pressedSet.has(7) ? 'bg-cyan-400' : 'bg-zinc-800']"></div>
          <div class="absolute inset-1/2 -translate-x-1/2 -translate-y-1/2 h-9 w-9 bg-zinc-800 flex items-center justify-center">
            <div class="h-4 w-4 rounded-full bg-zinc-900/90"></div>
          </div>
        </div>
      </div>

      <button
        @pointerdown="onBtnDown(2, $event)"
        @pointerup="onBtnUp(2, $event)"
        @pointercancel="onBtnUp(2, $event)"
        :class="[
          'rounded-full border px-4 py-1.5 text-[10px] font-black tracking-widest uppercase transition',
          pressedSet.has(2) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-800/90 text-zinc-300 border-zinc-600',
        ]"
      >
        {{ selectLabel }}
      </button>
    </div>

    <!-- PANTALLA ENMARCADA EN CARCASA -->
    <div
      :class="[
        'relative flex flex-col items-center justify-center rounded-2xl border-2 p-2 sm:p-2.5 shadow-2xl overflow-hidden',
        theme.bezel,
        showControls && !isLandscape ? 'w-full flex-1 min-h-0' : 'h-full flex-1 min-w-0',
      ]"
    >
      <!-- Indicador LED + Marca de consola -->
      <div class="flex w-full items-center justify-between px-1.5 pb-1.5 shrink-0">
        <div class="flex items-center gap-1.5">
          <span :class="['h-2 w-2 rounded-full', theme.led]"></span>
          <span class="text-[9px] font-mono uppercase tracking-widest text-zinc-400">POWER</span>
        </div>
        <span class="text-[10px] font-black italic tracking-[0.22em] text-zinc-300/80 uppercase">
          {{ theme.brand }}
        </span>
        <span class="text-[9px] font-mono text-zinc-500 uppercase">{{ game.system }}</span>
      </div>

      <!-- Slot de la pantalla del emulador -->
      <div class="relative w-full flex-1 min-h-0 rounded-xl overflow-hidden bg-black flex items-center justify-center">
        <slot />
      </div>
    </div>

    <!-- LADO DERECHO EN HORIZONTAL (R + Botones separados + Start) -->
    <div
      v-if="showControls && isLandscape"
      class="flex flex-col items-center justify-between h-full w-40 sm:w-48 shrink-0 py-2"
    >
      <button
        v-if="hasShoulders"
        @pointerdown="onBtnDown(11, $event)"
        @pointerup="onBtnUp(11, $event)"
        @pointercancel="onBtnUp(11, $event)"
        :class="[
          'w-24 rounded-t-2xl rounded-b-lg border py-2 text-xs font-black tracking-widest transition',
          pressedSet.has(11) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-800/90 text-zinc-200 border-zinc-600 shadow-inner',
        ]"
      >
        R
      </button>
      <div v-else class="h-8"></div>

      <!-- Botones de acción (2btn separados / 3btn / 4btn / 6btn) -->
      <div class="flex items-center justify-center">
        <!-- 2 Botones (B y A inclinados y ampliamente separados) -->
        <div
          v-if="actionLayout.mode === 'two'"
          :class="['flex items-center', spacing === 'wide' ? 'gap-6' : 'gap-3']"
        >
          <button
            @pointerdown="onBtnDown(actionLayout.buttons[0].idx, $event)"
            @pointerup="onBtnUp(actionLayout.buttons[0].idx, $event)"
            @pointercancel="onBtnUp(actionLayout.buttons[0].idx, $event)"
            :class="['mt-8 flex h-14 w-14 items-center justify-center rounded-full border-2 text-lg font-black shadow-lg transition', actionLayout.buttons[0].cls, pressedSet.has(actionLayout.buttons[0].idx) ? 'scale-90 brightness-125' : '']"
          >
            {{ actionLayout.buttons[0].label }}
          </button>
          <button
            @pointerdown="onBtnDown(actionLayout.buttons[1].idx, $event)"
            @pointerup="onBtnUp(actionLayout.buttons[1].idx, $event)"
            @pointercancel="onBtnUp(actionLayout.buttons[1].idx, $event)"
            :class="['-mt-8 flex h-14 w-14 items-center justify-center rounded-full border-2 text-lg font-black shadow-lg transition', actionLayout.buttons[1].cls, pressedSet.has(actionLayout.buttons[1].idx) ? 'scale-90 brightness-125' : '']"
          >
            {{ actionLayout.buttons[1].label }}
          </button>
        </div>

        <!-- 3 Botones (Sega) -->
        <div
          v-else-if="actionLayout.mode === 'row3'"
          :class="['flex items-center', spacing === 'wide' ? 'gap-3' : 'gap-1.5']"
        >
          <button
            v-for="(btn, i) in actionLayout.buttons"
            :key="btn.idx"
            @pointerdown="onBtnDown(btn.idx, $event)"
            @pointerup="onBtnUp(btn.idx, $event)"
            @pointercancel="onBtnUp(btn.idx, $event)"
            :class="['flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', i === 0 ? 'mt-6' : i === 2 ? '-mt-6' : '', btn.cls, pressedSet.has(btn.idx) ? 'scale-90 brightness-125' : '']"
          >
            {{ btn.label }}
          </button>
        </div>

        <!-- 6 Botones Arcade -->
        <div v-else-if="actionLayout.mode === 'grid6'" class="grid grid-cols-3 gap-2.5">
          <button
            v-for="btn in actionLayout.buttons"
            :key="btn.idx"
            @pointerdown="onBtnDown(btn.idx, $event)"
            @pointerup="onBtnUp(btn.idx, $event)"
            @pointercancel="onBtnUp(btn.idx, $event)"
            :class="['flex h-11 w-11 items-center justify-center rounded-full border-2 text-xs font-black shadow-lg transition', btn.cls, pressedSet.has(btn.idx) ? 'scale-90 brightness-125' : '']"
          >
            {{ btn.label }}
          </button>
        </div>

        <!-- 4 Botones Diamante espaciado -->
        <div
          v-else
          :class="['relative', spacing === 'wide' ? 'h-38 w-38' : 'h-32 w-32']"
        >
          <button
            @pointerdown="onBtnDown(actionLayout.buttons.top.idx, $event)"
            @pointerup="onBtnUp(actionLayout.buttons.top.idx, $event)"
            @pointercancel="onBtnUp(actionLayout.buttons.top.idx, $event)"
            :class="['absolute top-0 left-1/2 -translate-x-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', actionLayout.buttons.top.cls, pressedSet.has(actionLayout.buttons.top.idx) ? 'scale-90 brightness-125' : '']"
          >
            {{ actionLayout.buttons.top.label }}
          </button>
          <button
            @pointerdown="onBtnDown(actionLayout.buttons.left.idx, $event)"
            @pointerup="onBtnUp(actionLayout.buttons.left.idx, $event)"
            @pointercancel="onBtnUp(actionLayout.buttons.left.idx, $event)"
            :class="['absolute left-0 top-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', actionLayout.buttons.left.cls, pressedSet.has(actionLayout.buttons.left.idx) ? 'scale-90 brightness-125' : '']"
          >
            {{ actionLayout.buttons.left.label }}
          </button>
          <button
            @pointerdown="onBtnDown(actionLayout.buttons.right.idx, $event)"
            @pointerup="onBtnUp(actionLayout.buttons.right.idx, $event)"
            @pointercancel="onBtnUp(actionLayout.buttons.right.idx, $event)"
            :class="['absolute right-0 top-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', actionLayout.buttons.right.cls, pressedSet.has(actionLayout.buttons.right.idx) ? 'scale-90 brightness-125' : '']"
          >
            {{ actionLayout.buttons.right.label }}
          </button>
          <button
            @pointerdown="onBtnDown(actionLayout.buttons.bottom.idx, $event)"
            @pointerup="onBtnUp(actionLayout.buttons.bottom.idx, $event)"
            @pointercancel="onBtnUp(actionLayout.buttons.bottom.idx, $event)"
            :class="['absolute bottom-0 left-1/2 -translate-x-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', actionLayout.buttons.bottom.cls, pressedSet.has(actionLayout.buttons.bottom.idx) ? 'scale-90 brightness-125' : '']"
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
          'rounded-full border px-4 py-1.5 text-[10px] font-black tracking-widest uppercase transition',
          pressedSet.has(3) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-800/90 text-zinc-300 border-zinc-600',
        ]"
      >
        START
      </button>
    </div>

    <!-- PANEL INFERIOR EN MODO PORTÁTIL VERTICAL (Game Boy / GBA style) -->
    <div
      v-if="showControls && !isLandscape"
      class="w-full max-w-md shrink-0 px-2 pb-2 pt-1 space-y-3"
    >
      <!-- Gatillos L y R solo si la consola los usa -->
      <div v-if="hasShoulders" class="flex items-center justify-between px-2">
        <button
          @pointerdown="onBtnDown(10, $event)"
          @pointerup="onBtnUp(10, $event)"
          @pointercancel="onBtnUp(10, $event)"
          :class="[
            'w-24 rounded-xl border py-2 text-xs font-black tracking-widest transition',
            pressedSet.has(10) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-900/80 text-zinc-200 border-zinc-600',
          ]"
        >
          L
        </button>
        <button
          @pointerdown="onBtnDown(11, $event)"
          @pointerup="onBtnUp(11, $event)"
          @pointercancel="onBtnUp(11, $event)"
          :class="[
            'w-24 rounded-xl border py-2 text-xs font-black tracking-widest transition',
            pressedSet.has(11) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-900/80 text-zinc-200 border-zinc-600',
          ]"
        >
          R
        </button>
      </div>

      <!-- Zona principal: Cruceta izquierda + Botones derecha bien separados -->
      <div class="flex items-center justify-between px-2 py-1">
        <!-- D-Pad -->
        <div
          ref="dpadRef"
          @pointerdown="onDpadDown"
          @pointermove="onDpadMove"
          @pointerup="onDpadUp"
          @pointercancel="onDpadUp"
          class="relative h-36 w-36 rounded-full bg-black/35 border border-white/10 flex items-center justify-center shadow-inner"
        >
          <div class="pointer-events-none relative h-30 w-30">
            <div :class="['absolute top-0 left-1/2 -translate-x-1/2 h-11 w-10 rounded-t-lg border border-zinc-600 transition', pressedSet.has(4) ? 'bg-cyan-400' : 'bg-zinc-800']"></div>
            <div :class="['absolute bottom-0 left-1/2 -translate-x-1/2 h-11 w-10 rounded-b-lg border border-zinc-600 transition', pressedSet.has(5) ? 'bg-cyan-400' : 'bg-zinc-800']"></div>
            <div :class="['absolute left-0 top-1/2 -translate-y-1/2 h-10 w-11 rounded-l-lg border border-zinc-600 transition', pressedSet.has(6) ? 'bg-cyan-400' : 'bg-zinc-800']"></div>
            <div :class="['absolute right-0 top-1/2 -translate-y-1/2 h-10 w-11 rounded-r-lg border border-zinc-600 transition', pressedSet.has(7) ? 'bg-cyan-400' : 'bg-zinc-800']"></div>
            <div class="absolute inset-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-10 bg-zinc-800 flex items-center justify-center">
              <div class="h-4 w-4 rounded-full bg-zinc-900/90"></div>
            </div>
          </div>
        </div>

        <!-- Botones de Acción -->
        <div class="flex items-center justify-center">
          <div
            v-if="actionLayout.mode === 'two'"
            :class="['flex items-center', spacing === 'wide' ? 'gap-6' : 'gap-3']"
          >
            <button
              @pointerdown="onBtnDown(actionLayout.buttons[0].idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons[0].idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons[0].idx, $event)"
              :class="['mt-9 flex h-15 w-15 items-center justify-center rounded-full border-2 text-xl font-black shadow-lg transition', actionLayout.buttons[0].cls, pressedSet.has(actionLayout.buttons[0].idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons[0].label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons[1].idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons[1].idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons[1].idx, $event)"
              :class="['-mt-9 flex h-15 w-15 items-center justify-center rounded-full border-2 text-xl font-black shadow-lg transition', actionLayout.buttons[1].cls, pressedSet.has(actionLayout.buttons[1].idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons[1].label }}
            </button>
          </div>

          <div
            v-else-if="actionLayout.mode === 'row3'"
            :class="['flex items-center', spacing === 'wide' ? 'gap-3' : 'gap-1.5']"
          >
            <button
              v-for="(btn, i) in actionLayout.buttons"
              :key="btn.idx"
              @pointerdown="onBtnDown(btn.idx, $event)"
              @pointerup="onBtnUp(btn.idx, $event)"
              @pointercancel="onBtnUp(btn.idx, $event)"
              :class="['flex h-13 w-13 items-center justify-center rounded-full border-2 text-base font-black shadow-lg transition', i === 0 ? 'mt-7' : i === 2 ? '-mt-7' : '', btn.cls, pressedSet.has(btn.idx) ? 'scale-90 brightness-125' : '']"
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
              :class="['flex h-12 w-12 items-center justify-center rounded-full border-2 text-xs font-black shadow-lg transition', btn.cls, pressedSet.has(btn.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ btn.label }}
            </button>
          </div>

          <div
            v-else
            :class="['relative', spacing === 'wide' ? 'h-38 w-38' : 'h-32 w-32']"
          >
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.top.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.top.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.top.idx, $event)"
              :class="['absolute top-0 left-1/2 -translate-x-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', actionLayout.buttons.top.cls, pressedSet.has(actionLayout.buttons.top.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.top.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.left.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.left.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.left.idx, $event)"
              :class="['absolute left-0 top-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', actionLayout.buttons.left.cls, pressedSet.has(actionLayout.buttons.left.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.left.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.right.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.right.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.right.idx, $event)"
              :class="['absolute right-0 top-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', actionLayout.buttons.right.cls, pressedSet.has(actionLayout.buttons.right.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.right.label }}
            </button>
            <button
              @pointerdown="onBtnDown(actionLayout.buttons.bottom.idx, $event)"
              @pointerup="onBtnUp(actionLayout.buttons.bottom.idx, $event)"
              @pointercancel="onBtnUp(actionLayout.buttons.bottom.idx, $event)"
              :class="['absolute bottom-0 left-1/2 -translate-x-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 text-sm font-black shadow-lg transition', actionLayout.buttons.bottom.cls, pressedSet.has(actionLayout.buttons.bottom.idx) ? 'scale-90 brightness-125' : '']"
            >
              {{ actionLayout.buttons.bottom.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Botones centrales SELECT / START -->
      <div class="flex items-center justify-center gap-6 pt-1">
        <button
          @pointerdown="onBtnDown(2, $event)"
          @pointerup="onBtnUp(2, $event)"
          @pointercancel="onBtnUp(2, $event)"
          :class="[
            'rounded-full border px-5 py-1.5 text-[10px] font-black tracking-widest uppercase transition',
            pressedSet.has(2) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-900/90 text-zinc-300 border-zinc-600',
          ]"
        >
          {{ selectLabel }}
        </button>
        <button
          @pointerdown="onBtnDown(3, $event)"
          @pointerup="onBtnUp(3, $event)"
          @pointercancel="onBtnUp(3, $event)"
          :class="[
            'rounded-full border px-5 py-1.5 text-[10px] font-black tracking-widest uppercase transition',
            pressedSet.has(3) ? 'bg-cyan-400 text-zinc-950 border-cyan-200 scale-95' : 'bg-zinc-900/90 text-zinc-300 border-zinc-600',
          ]"
        >
          START
        </button>
      </div>
    </div>
  </div>
</template>
