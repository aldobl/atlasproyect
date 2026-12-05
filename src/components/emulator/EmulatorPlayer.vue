<script setup>
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import {
  X,
  Maximize2,
  SlidersHorizontal,
  Tv,
  RotateCcw,
  Sparkles,
  Save,
  FolderOpen,
  Gauge,
  WifiOff,
  Gamepad2,
  Volume2,
  VolumeX,
  Loader2,
  ChevronUp,
  ChevronDown,
  Users,
  Copy,
  Check,
  MessageSquare,
  Radio,
  Eye,
  Play,
  Globe,
  CheckCircle2,
  Trash2,
  HardDrive,
  Bluetooth,
  EyeOff,
} from 'lucide-vue-next'
import { getCoreForGame, SYSTEMS, WEBGL_SHADERS, AVAILABLE_CORES } from '../../services/coreMapper'
import { getOfflineRomRecord, formatBytes } from '../../services/offlineRomService'
import { getCachedRom, putCachedRom } from '../../services/romCacheService'
import { watchGamepads } from '../../services/gamepadService'
import { createHostBroadcaster } from '../../services/streamService'
import { createRemotePlayHost } from '../../services/remotePlayService'
import { subscribeStreamChat } from '../../services/firebaseService'
import { useLibraryStore } from '../../stores/libraryStore'
import { useLobbyStore } from '../../stores/lobbyStore'
import { useStatsStore } from '../../stores/statsStore'
import { useAuthStore } from '../../stores/authStore'
import { useStreamStore } from '../../stores/streamStore'
import ConsoleShell from './ConsoleShell.vue'
import ChatPanel from '../chat/ChatPanel.vue'

const props = defineProps({
  game: { type: Object, required: true },
})
const emit = defineEmits(['close'])

const library = useLibraryStore()
const lobby = useLobbyStore()
const stats = useStatsStore()
const auth = useAuthStore()
const streamStore = useStreamStore()

const containerRef = ref(null)
const iframeRef = ref(null)
const showSettings = ref(false)
const showChat = ref(false)
const hudCollapsed = ref(false)
const showNetplayTip = ref(true)

// Detección de Mando Bluetooth / USB (oculta controles táctiles automáticamente para centrar pantalla)
const connectedGamepads = ref([])
const hasBluetoothGamepad = computed(() => connectedGamepads.value.length > 0)
const activeGamepadName = computed(() => connectedGamepads.value[0]?.name || 'Mando externo')
// null = automático (oculta si hay mando Bluetooth); true = forzar mando en pantalla; false = forzar oculto
const touchControlsOverride = ref(null)
let unwatchGamepads = null
let wakeLockSentinel = null
const netplayModalOpen = ref(false)
const reloadCounter = ref(0)
const hasQuickSave = ref(false)
const isMuted = ref(false)
const copiedRoom = ref(false)
const toastMsg = ref('')
let toastTimer = null

// Estado en tiempo real de Auto-Netplay (Render)
const netplayAutoState = ref('idle') // 'idle' | 'working' | 'ready' | 'manual'
const netplayAutoDetail = ref('')

// Estado 2P Directo (cuando Admin elige 'direct')
const connectedP2Guests = ref([])
let remotePlayHost = null

// Streaming En Vivo (Espectadores)
const isLive = ref(false)
const togglingLive = ref(false)
const liveViewerCount = ref(0)
const streamChatMessages = ref([])
let broadcaster = null
let unsubStreamChat = null

const unreadChatCount = ref(0)

// Tracking de tiempo jugado para Ranking
let playStartMs = null
let statsInterval = null
let countedPlay = false

// PANTALLA DE CARGA ÚNICA
const readyToMount = ref(false)
const isBooting = ref(true)
const needsUserTapToBoot = ref(false)
const showSkipBootBtn = ref(false)
const loadPercent = ref(5)
const loadStage = ref('Conectando con tu bóveda...')
const loadDetail = ref('')
let skipTimer = null

const TIPS = [
  'Las ROMs que abres quedan en caché del navegador para cargar al instante la próxima vez.',
  'Puedes cambiar entre Carcasa, Clásica (EJS) o Limpia en Ajustes sin reiniciar tu partida.',
  'Toca la flecha arriba para ocultar la barra y aprovechar toda la pantalla.',
  'Toca Transmitir para que otros vean tu partida en vivo con chat.',
]
const randomTip = ref(TIPS[Math.floor(Math.random() * TIPS.length)])

const romLoadSource = ref('cloud') // 'offline' | 'cache' | 'local' | 'cloud'
const resolvedRomUrl = ref('')
const resolvedBiosUrl = ref('')
const createdBlobUrls = []

const activeRoom = computed(() =>
  lobby.activeRoom && lobby.activeRoom.gameId === props.game.id ? lobby.activeRoom : null
)

const effectiveNetplayUrl = computed(
  () => (activeRoom.value?.netplayUrl || lobby.effectiveNetplayUrl || '').trim().replace(/\/+$/, '')
)

const roomEffectiveMode = computed(() => {
  if (!activeRoom.value) return 'solo'
  return lobby.activeRoomMode === 'netplay' && effectiveNetplayUrl.value ? 'netplay' : 'direct'
})

const isNetplay2PSession = computed(() => roomEffectiveMode.value === 'netplay')
const isDirectHost2PSession = computed(
  () => roomEffectiveMode.value === 'direct' && Boolean(activeRoom.value) && lobby.isHostOfActiveRoom
)

const activeChatContext = computed(() => {
  if (activeRoom.value) {
    return {
      title: `Chat Sala ${activeRoom.value.code}`,
      messages: lobby.activeRoomMessages,
      send: (txt) => lobby.sendChatMessage(txt),
    }
  }
  if (isLive.value) {
    return {
      title: `Chat En Vivo (${liveViewerCount.value})`,
      messages: streamChatMessages.value,
      send: (txt) => streamStore.sendStreamMessage(auth.uid, txt),
    }
  }
  return {
    title: 'Chat del Salón',
    messages: lobby.generalMessages,
    send: (txt) => lobby.sendGeneralMessage(txt),
  }
})

watch(
  () => activeChatContext.value.messages.length,
  (newLen, oldLen) => {
    if (oldLen !== undefined && newLen > oldLen && !showChat.value) {
      unreadChatCount.value += newLen - oldLen
    }
  }
)

function toggleChatPanel() {
  showChat.value = !showChat.value
  if (showChat.value) {
    showSettings.value = false
    unreadChatCount.value = 0
  }
}

const activeCore = ref(activeRoom.value?.core || getCoreForGame(props.game))
const activeShader = ref(props.game.defaultShader || library.emuPrefs.shader || 'disabled')
const activeVsync = ref(props.game.vsync || library.emuPrefs.vsync || 'disabled')

const systemLabel = computed(() => SYSTEMS[props.game.system]?.label || props.game.system)
const prefs = computed(() => library.emuPrefs)

const effectiveControlMode = computed(() => {
  if (prefs.value.controlMode && prefs.value.controlMode !== 'auto') {
    return prefs.value.controlMode
  }
  return library.deviceProfile.isTouch ? 'atlas' : 'clean'
})

// Muestra la carcasa táctil salvo que haya un mando Bluetooth conectado (y el usuario no haya tocado "Mostrar mando")
const showTouchShellControls = computed(() => {
  if (touchControlsOverride.value === true) return true
  if (touchControlsOverride.value === false) return false
  if (hasBluetoothGamepad.value) return false
  return effectiveControlMode.value === 'atlas'
})

const useAtlasShell = computed(() => showTouchShellControls.value)

function toggleTouchControlsOverlay() {
  const nextShow = !showTouchShellControls.value
  touchControlsOverride.value = nextShow
  // Si el usuario estaba en modo 'native' (EJS), sincroniza también su visibilidad
  if (effectiveControlMode.value === 'native') {
    iframeRef.value?.contentWindow?.postMessage(
      { type: 'ejs-set-native-pad', visible: nextShow },
      '*'
    )
  }
  showToast(nextShow ? 'Mando en pantalla visible' : 'Mando oculto · Pantalla centrada')
}

// Capturamos el modo de gamepad inicial solo al montar el iframe; cambios posteriores se aplican por postMessage SIN recargar
const initialHideNativePad = ref(effectiveControlMode.value !== 'native')

const allowFullNativeMenu = computed(() => Boolean(library.isAdmin && prefs.value.showNativeMenu))
const hideNativeEjsMenuCss = computed(() => !allowFullNativeMenu.value && !isNetplay2PSession.value)

function toAbsoluteUrl(u) {
  if (!u || u.startsWith('blob:') || /^https?:\/\//i.test(u)) return u
  return new URL(u, window.location.href).href
}

const originalFileName = computed(() => {
  if (props.game.fileName) return props.game.fileName
  try {
    const cleanUrl = props.game.romUrl.split('?')[0]
    const lastPart = decodeURIComponent(cleanUrl.split('/').pop() || '')
    if (lastPart.includes('.')) return lastPart
  } catch {}
  return ''
})

const numericGameId = computed(() => {
  const key = (originalFileName.value || props.game.id || 'game').toLowerCase()
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  }
  return (hash % 899999) + 100000
})

const dataPath = computed(() => {
  if (prefs.value.dataSource === 'local') {
    return new URL('./emulatorjs/data/', window.location.href).href
  }
  return 'https://cdn.emulatorjs.org/stable/data/'
})

const iframeHtml = computed(() => {
  if (!readyToMount.value) return ''
  void reloadCounter.value

  const safeRom = JSON.stringify(toAbsoluteUrl(resolvedRomUrl.value))
  const safeBios = resolvedBiosUrl.value ? JSON.stringify(toAbsoluteUrl(resolvedBiosUrl.value)) : '""'
  const safeCore = JSON.stringify(activeCore.value)
  const safeFileName = JSON.stringify(originalFileName.value)
  const isArcade = ['fbneo', 'mame2003_plus', 'fbalpha2012_cps1', 'fbalpha2012_cps2'].includes(activeCore.value)
  const ejsGameName = isArcade && originalFileName.value ? originalFileName.value : props.game.title
  const safeName = JSON.stringify(ejsGameName)
  const safeShader = JSON.stringify(activeShader.value)
  const safeVsync = JSON.stringify(activeVsync.value)
  const safeDataPath = JSON.stringify(dataPath.value)
  const safeNetplay = JSON.stringify(isNetplay2PSession.value ? effectiveNetplayUrl.value : '')
  const safeGameId = JSON.stringify(numericGameId.value)
  const safeRoomCode = JSON.stringify(activeRoom.value?.code || '')
  const safePlayerName = JSON.stringify((auth.displayName || 'Player').slice(0, 18))
  const safeIsHost = JSON.stringify(Boolean(lobby.isHostOfActiveRoom))
  const safeAutoNetplay = JSON.stringify(Boolean(isNetplay2PSession.value && lobby.adminAutoNetplay))
  const hideCss = hideNativeEjsMenuCss.value
  const lockButtons = !allowFullNativeMenu.value
  const allowNetplayButton = isNetplay2PSession.value
  const hideNativePadInit = initialHideNativePad.value

  // FIX v0.13: CERO overrides de z-index o overflow en .ejs_popup_box / .ejs_netplay_parent / .ejs_settings_parent.
  // EmulatorJS maneja sus propias capas para que la ventana de "Crear una Sala" nunca quede bajo una capa oscura.
  const menuHideCss = hideCss
    ? `.ejs_menu_bar, .ejs_menu_button, .ejs_context_menu, .ejs_settings_parent, .ejs_cheat_parent { display: none !important; opacity: 0 !important; pointer-events: none !important; }`
    : `.ejs_cheat_parent { display: none !important; }`

  const padHideCssText = `.ejs_virtualGamepad_parent, .ejs_virtualGamepad_button, .ejs_dpad_main, .ejs_virtualGamepad_left, .ejs_virtualGamepad_right { display: none !important; opacity: 0 !important; pointer-events: none !important; }`

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    html, body, #game { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
    ${menuHideCss}
  </style>
  <style id="atlas-pad-style">${hideNativePadInit ? padHideCssText : ''}</style>
</head>
<body>
  <div id="game"></div>
  <script>
    (async function () {
      let romInput = ${safeRom};
      const origName = ${safeFileName};
      const roomCode = ${safeRoomCode};
      const playerName = ${safePlayerName};
      const isHost = ${safeIsHost};
      const autoNetplayEnabled = ${safeAutoNetplay};
      const PAD_HIDE_CSS = ${JSON.stringify(padHideCssText)};

      const needsFileWrap =
        origName &&
        typeof romInput === 'string' &&
        (romInput.startsWith('blob:') || !romInput.split('?')[0].endsWith(origName));

      if (needsFileWrap) {
        const res = await fetch(romInput);
        const blob = await res.blob();
        romInput = new File([blob], origName, { type: 'application/octet-stream' });
      }

      window.EJS_player = '#game';
      window.EJS_core = ${safeCore};
      window.EJS_gameUrl = romInput;
      window.EJS_gameName = ${safeName};
      window.EJS_gameID = ${safeGameId};
      if (${safeBios}) window.EJS_biosUrl = ${safeBios};
      if (${safeNetplay}) {
        window.EJS_netplayServer = ${safeNetplay};
        window.EJS_netplayUrl = ${safeNetplay};
        window.EJS_netplayICEServers = [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' }
        ];
      }
      window.EJS_pathtodata = ${safeDataPath};
      window.EJS_language = 'es-ES';
      window.EJS_color = '#06b6d4';
      window.EJS_startOnLoaded = true;
      window.EJS_threads = false;
      window.EJS_AdUrl = '';
      window.EJS_defaultOptions = {
        shader: ${safeShader},
        vsync: ${safeVsync},
        'save-state-location': 'browser'
      };

      ${
        lockButtons
          ? `window.EJS_Buttons = {
        playPause: false,
        restart: false,
        mute: false,
        settings: false,
        fullscreen: false,
        saveState: false,
        loadState: false,
        screenRecord: false,
        gamepad: false,
        cheat: false,
        volume: false,
        saveSavFiles: false,
        loadSavFiles: false,
        quickSave: false,
        quickLoad: false,
        screenshot: false,
        cacheManager: false,
        exitEmulation: false,
        netplay: ${allowNetplayButton ? 'true' : 'false'}
      };`
          : ''
      }

      let gameStartedSent = false;
      let autoNetplayStarted = false;

      function sleep(ms) {
        return new Promise((r) => setTimeout(r, ms));
      }

      function setInputValue(el, val) {
        if (!el) return;
        el.focus();
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }

      function isVisible(el) {
        if (!el) return false;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }

      function findVisibleButtons(root = document) {
        return Array.from(root.querySelectorAll('button, [role="button"], .ejs_popup_submit, .ejs_menu_button')).filter(isVisible);
      }

      function hasOpenPopup() {
        return Array.from(document.querySelectorAll('.ejs_popup_box, .ejs_netplay_parent')).some(isVisible);
      }

      function openNetplayPopup() {
        const emu = window.EJS_emulator;
        const directBtn = emu?.elements?.buttons?.netplay;
        if (directBtn && typeof directBtn.click === 'function') {
          directBtn.click();
          window.parent.postMessage({ type: 'ejs-netplay-modal', open: true }, '*');
          return true;
        }
        const selectors = [
          '[data-btn="netplay"]',
          '.ejs_netplay_button',
          'button[title*="netplay" i]',
          'button[aria-label*="netplay" i]',
          '.ejs_menu_button[data-btn="netplay"]'
        ];
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (el) {
            el.click();
            window.parent.postMessage({ type: 'ejs-netplay-modal', open: true }, '*');
            return true;
          }
        }
        const allBtns = Array.from(document.querySelectorAll('.ejs_menu_bar button, .ejs_menu_bar .ejs_menu_button'));
        for (const b of allBtns) {
          const t = (b.textContent || b.title || b.getAttribute('data-btn') || '').toLowerCase();
          if (t.includes('netplay') || t.includes('red') || t.includes('multiplayer')) {
            b.click();
            window.parent.postMessage({ type: 'ejs-netplay-modal', open: true }, '*');
            return true;
          }
        }
        const visibleBtns = allBtns.filter((b) => getComputedStyle(b).display !== 'none');
        if (visibleBtns.length === 1) {
          visibleBtns[0].click();
          window.parent.postMessage({ type: 'ejs-netplay-modal', open: true }, '*');
          return true;
        }
        const bar = document.querySelector('.ejs_menu_bar');
        if (bar) {
          bar.classList.remove('ejs_menu_bar_hidden');
          bar.style.opacity = '1';
          bar.style.display = 'flex';
          bar.style.visibility = 'visible';
        }
        return false;
      }

      // Vigila cuando el usuario cierra el popup de Netplay para restaurar CRT y asegurar que el juego no quede pausado
      let lastPopupState = false;
      setInterval(() => {
        const openNow = hasOpenPopup();
        if (openNow !== lastPopupState) {
          lastPopupState = openNow;
          window.parent.postMessage({ type: 'ejs-netplay-modal', open: openNow }, '*');
        }
      }, 400);

      /**
       * Auto-Netplay seguro (v0.13):
       * - NUNCA hace doble clic sobre "Crear una Sala" (evita apilar capas oscuras).
       * - Solo rellena y confirma si detecta inputs nuevos reales en el formulario.
       */
      async function runAutoNetplay() {
        if (!autoNetplayEnabled || !roomCode || autoNetplayStarted) return;
        autoNetplayStarted = true;

        window.parent.postMessage({
          type: 'ejs-netplay-status',
          state: 'working',
          detail: isHost ? 'Abriendo Netplay para crear ' + roomCode + '...' : 'Buscando sala ' + roomCode + ' en Render...'
        }, '*');

        await sleep(1000);

        const emu = window.EJS_emulator;
        try {
          if (emu?.netplay && typeof emu.netplay.setName === 'function') {
            emu.netplay.setName(playerName);
          }
        } catch {}

        const opened = openNetplayPopup();
        if (!opened) {
          window.parent.postMessage({
            type: 'ejs-netplay-status',
            state: 'manual',
            detail: 'Toca "Conectar 2P" arriba para enlazar.'
          }, '*');
          return;
        }

        await sleep(650);

        // Rellenar nombre del jugador si aparece un campo de nombre en la vista principal
        const initialInputs = Array.from(document.querySelectorAll('input[type="text"], input:not([type])')).filter(isVisible);
        for (const inp of initialInputs) {
          const hint = ((inp.placeholder || '') + ' ' + (inp.name || '') + ' ' + (inp.id || '')).toLowerCase();
          if (hint.includes('name') || hint.includes('nombre') || hint.includes('user')) {
            if (!inp.value || inp.value.toLowerCase().includes('player')) {
              setInputValue(inp, playerName);
            }
          }
        }

        if (isHost) {
          const createTabBtn = findVisibleButtons().find((b) => {
            const t = (b.textContent || '').trim().toLowerCase();
            return t.includes('create') || t.includes('crear');
          });
          if (!createTabBtn) {
            window.parent.postMessage({
              type: 'ejs-netplay-status',
              state: 'manual',
              detail: 'Crea la sala manualmente con código ' + roomCode
            }, '*');
            return;
          }

          // Guardamos referencia al botón inicial para JAMÁS volver a hacerle clic
          createTabBtn.click();
          await sleep(650);

          const formInputs = Array.from(document.querySelectorAll('input')).filter(isVisible);
          let roomFilled = false;
          for (const inp of formInputs) {
            const type = (inp.type || 'text').toLowerCase();
            const hint = ((inp.placeholder || '') + ' ' + (inp.name || '') + ' ' + (inp.previousElementSibling?.textContent || '')).toLowerCase();
            if (type === 'number' || hint.includes('max') || hint.includes('player') || hint.includes('jugador')) {
              if (type === 'number') setInputValue(inp, '2');
              continue;
            }
            if (type === 'password' || hint.includes('pass') || hint.includes('contra')) {
              continue;
            }
            if (hint.includes('name') || hint.includes('nombre')) {
              if (!inp.value) setInputValue(inp, playerName);
              continue;
            }
            if (hint.includes('room') || hint.includes('sala') || !roomFilled) {
              setInputValue(inp, roomCode);
              roomFilled = true;
            }
          }

          // Solo confirma automáticamente si existe un botón DISTINTO al botón inicial
          const confirmBtn = findVisibleButtons().reverse().find((b) => {
            if (b === createTabBtn) return false;
            const t = (b.textContent || '').trim().toLowerCase();
            return (t.includes('create') || t.includes('crear') || t.includes('open') || t.includes('abrir') || t === 'ok') && !t.includes('close') && !t.includes('cerrar') && !t.includes('cancel');
          });

          if (confirmBtn && roomFilled) {
            await sleep(250);
            confirmBtn.click();
            await sleep(700);
            window.parent.postMessage({
              type: 'ejs-netplay-status',
              state: 'ready',
              detail: 'Sala ' + roomCode + ' creada en Render · Esperando P2'
            }, '*');
            return;
          }

          window.parent.postMessage({
            type: 'ejs-netplay-status',
            state: 'manual',
            detail: 'Completa el formulario con código ' + roomCode + ' y toca Crear'
          }, '*');
          return;
        }

        // INVITADO (P2): buscar la sala AT-XXXX con reintentos
        for (let attempt = 0; attempt < 10; attempt++) {
          const candidates = Array.from(document.querySelectorAll('tr, li, div')).filter((el) => {
            if (!isVisible(el)) return false;
            const txt = (el.textContent || '').toUpperCase();
            return txt.includes(roomCode.toUpperCase()) && el.children.length <= 6;
          });

          for (const row of candidates) {
            const joinBtn = Array.from(row.querySelectorAll('button, [role="button"]')).find((b) => {
              const t = (b.textContent || '').trim().toLowerCase();
              return isVisible(b) && (t.includes('join') || t.includes('unir') || t.includes('entrar') || t === '');
            });
            if (joinBtn) {
              joinBtn.click();
              await sleep(600);
              window.parent.postMessage({
                type: 'ejs-netplay-status',
                state: 'ready',
                detail: 'Conectado automáticamente a sala ' + roomCode
              }, '*');
              return;
            }
          }

          const refreshBtn = findVisibleButtons().find((b) => {
            const t = (b.textContent || '').trim().toLowerCase();
            return t.includes('refresh') || t.includes('actualizar') || t.includes('reload');
          });
          if (refreshBtn) refreshBtn.click();
          await sleep(1200);
        }

        window.parent.postMessage({
          type: 'ejs-netplay-status',
          state: 'manual',
          detail: 'Cuando P1 cree ' + roomCode + ', selecciona la sala y pulsa Unirse'
        }, '*');
      }

      function notifyGameStarted() {
        if (gameStartedSent) return;
        gameStartedSent = true;
        clearInterval(bootWatcher);
        window.parent.postMessage({ type: 'ejs-started' }, '*');
        if (autoNetplayEnabled && roomCode) {
          runAutoNetplay();
        }
      }

      window.EJS_ready = function () {
        window.parent.postMessage({ type: 'ejs-ready' }, '*');
      };

      window.EJS_onGameStart = function () {
        notifyGameStarted();
      };

      let lastText = '';
      const bootWatcher = setInterval(() => {
        if (gameStartedSent) return;
        const startBtn = document.querySelector('.ejs_start_button');
        if (startBtn && startBtn.offsetParent !== null) {
          try { startBtn.click(); } catch {}
          window.parent.postMessage({ type: 'ejs-needs-tap' }, '*');
        }
        const loadingEl = document.querySelector('.ejs_loading_text, .ejs_text');
        const txt = (loadingEl?.textContent || '').trim();
        if (txt && txt !== lastText) {
          lastText = txt;
          window.parent.postMessage({ type: 'ejs-boot-status', text: txt }, '*');
        }
        const emu = window.EJS_emulator;
        const canvas = document.querySelector('canvas');
        if (emu && emu.gameManager && emu.started && canvas && canvas.width > 0) {
          notifyGameStarted();
        }
      }, 280);

      window.addEventListener('message', async (ev) => {
        const emu = window.EJS_emulator;
        if (!ev.data) return;

        // Cambio instantáneo de controles (Carcasa <-> Clásica EJS <-> Limpia) SIN recargar el juego
        if (ev.data.type === 'ejs-set-native-pad') {
          const styleEl = document.getElementById('atlas-pad-style');
          if (styleEl) {
            styleEl.textContent = ev.data.visible ? '' : PAD_HIDE_CSS;
          }
          try {
            if (emu && typeof emu.toggleVirtualGamepad === 'function') {
              emu.toggleVirtualGamepad(Boolean(ev.data.visible));
            }
          } catch {}
          return;
        }

        if (ev.data.type === 'ejs-resume-game') {
          try {
            // Cierra cualquier popup atascado y reanuda el emulador
            document.querySelectorAll('.ejs_popup_box').forEach((el) => {
              const closeBtn = Array.from(el.querySelectorAll('button')).find((b) => {
                const t = (b.textContent || '').trim().toLowerCase();
                return t.includes('cerrar') || t.includes('close') || t.includes('cancel');
              });
              if (closeBtn) closeBtn.click();
            });
            if (emu && typeof emu.play === 'function') emu.play();
          } catch {}
          return;
        }

        if (ev.data.type === 'ejs-force-start') {
          const btn = document.querySelector('.ejs_start_button');
          if (btn) btn.click();
          return;
        }

        if (ev.data.type === 'ejs-open-netplay') {
          const opened = openNetplayPopup();
          if (!opened) {
            window.parent.postMessage({
              type: 'ejs-toast',
              text: 'Verifica que el núcleo soporte Netplay (ej: fbneo/snes9x) o revisa Render en Admin'
            }, '*');
          }
          return;
        }

        if (ev.data.type === 'ejs-input') {
          const playerPort = typeof ev.data.player === 'number' ? ev.data.player : 0;
          if (emu && emu.gameManager && typeof emu.gameManager.simulateInput === 'function') {
            emu.gameManager.simulateInput(playerPort, ev.data.index, ev.data.pressed ? 1 : 0);
          }
          return;
        }

        if (ev.data.type === 'ejs-mute') {
          if (emu && typeof emu.setVolume === 'function') {
            emu.setVolume(ev.data.muted ? 0 : 1);
          }
          return;
        }

        if (!emu || !emu.gameManager) {
          window.parent.postMessage({ type: 'ejs-toast', text: 'Espera a que inicie el juego para guardar' }, '*');
          return;
        }

        if (ev.data.type === 'ejs-quick-save') {
          try {
            const raw = await emu.gameManager.getState();
            const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
            window.parent.postMessage({ type: 'ejs-save-data', state: bytes }, '*');
          } catch {
            window.parent.postMessage({ type: 'ejs-toast', text: 'Este núcleo no permitió guardar estado' }, '*');
          }
        }
        if (ev.data.type === 'ejs-quick-load' && ev.data.state) {
          try {
            const bytes = ev.data.state instanceof Uint8Array ? ev.data.state : new Uint8Array(ev.data.state);
            emu.gameManager.loadState(bytes);
            window.parent.postMessage({ type: 'ejs-toast', text: ev.data.fromCloud ? 'Partida cargada desde la nube' : 'Partida cargada' }, '*');
          } catch {
            window.parent.postMessage({ type: 'ejs-toast', text: 'Error al cargar la partida' }, '*');
          }
        }
      });

      window.parent.postMessage({ type: 'ejs-loading-core' }, '*');
      const loader = document.createElement('script');
      loader.src = ${safeDataPath} + 'loader.js';
      loader.onerror = () => {
        window.parent.postMessage({ type: 'ejs-toast', text: 'No se pudo cargar EmulatorJS (revisa conexión)' }, '*');
        notifyGameStarted();
      };
      document.body.appendChild(loader);
    })();
  <\/script>
</body>
</html>`
})

function showToast(text) {
  toastMsg.value = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toastMsg.value = ''), 3200)
}

function forwardShellInput({ index, pressed }) {
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-input', player: 0, index, pressed }, '*')
}

function forwardRemoteP2Input({ player, index, pressed }) {
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-input', player, index, pressed }, '*')
}

function triggerOpenNetplay() {
  showChat.value = false
  showSettings.value = false
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-open-netplay' }, '*')
}

function triggerResumeGame() {
  netplayModalOpen.value = false
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-resume-game' }, '*')
  showToast('Pantalla reanudada')
}

function forceStartFromOverlay() {
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-force-start' }, '*')
  needsUserTapToBoot.value = false
  loadStage.value = 'Iniciando consola...'
  loadPercent.value = 96
}

function toggleMute() {
  isMuted.value = !isMuted.value
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-mute', muted: isMuted.value }, '*')
}

function triggerQuickSave() {
  iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-quick-save' }, '*')
}

async function triggerQuickLoad() {
  const saved = await library.loadBestQuickState(props.game.id)
  if (!saved?.state) {
    showToast('Aún no hay guardado rápido para este juego')
    return
  }
  iframeRef.value?.contentWindow?.postMessage(
    { type: 'ejs-quick-load', state: saved.state, fromCloud: saved.fromCloud },
    '*'
  )
}

async function copyRoomCode() {
  if (!activeRoom.value) return
  await navigator.clipboard.writeText(activeRoom.value.code)
  copiedRoom.value = true
  showToast(`Código ${activeRoom.value.code} copiado`)
  setTimeout(() => (copiedRoom.value = false), 2000)
}

async function handleCloseRoomFromGame() {
  if (!activeRoom.value || !lobby.canCloseRoom(activeRoom.value)) return
  await stopHost2PBridge()
  await lobby.closeRoom(activeRoom.value)
  showToast('Sala 2P cerrada definitivamente')
}

// ---------- MOTOR HOST 2P DIRECTO ----------
async function startHost2PBridgeIfNeeded() {
  if (!isDirectHost2PSession.value || !activeRoom.value || remotePlayHost) return
  try {
    await lobby.markActiveRoomPlaying()
    remotePlayHost = createRemotePlayHost({
      roomId: activeRoom.value.id,
      getCanvas: () => {
        try {
          return iframeRef.value?.contentDocument?.querySelector('canvas') || null
        } catch {
          return null
        }
      },
      onRemoteInput: (inp) => forwardRemoteP2Input(inp),
      onGuestChange: (guests) => {
        const prev = connectedP2Guests.value.length
        connectedP2Guests.value = guests
        if (guests.length > prev) {
          showToast(`¡${guests[0].displayName} se conectó como Jugador 2!`)
        }
      },
    })
    await remotePlayHost.start()
  } catch (err) {
    showToast(err.message || 'No se pudo activar el puente 2P')
  }
}

async function stopHost2PBridge() {
  if (remotePlayHost) {
    await remotePlayHost.stop().catch(() => {})
    remotePlayHost = null
  }
  connectedP2Guests.value = []
}

// ---------- TRANSMISIÓN EN VIVO (ESPECTADORES) ----------
async function toggleLiveBroadcast() {
  if (!auth.canAccessCloudCatalog) {
    showToast('Necesitas una cuenta aprobada para transmitir en vivo')
    return
  }
  if (togglingLive.value) return
  togglingLive.value = true

  try {
    if (isLive.value) {
      await stopBroadcast()
      showToast('Transmisión finalizada')
    } else {
      broadcaster = createHostBroadcaster({
        hostUser: {
          uid: auth.uid,
          displayName: auth.displayName,
          photoURL: auth.photoURL,
        },
        game: props.game,
        getCanvas: () => {
          try {
            return iframeRef.value?.contentDocument?.querySelector('canvas') || null
          } catch {
            return null
          }
        },
        onViewerCountChange: (count) => {
          liveViewerCount.value = count
          streamStore.myViewerCount = count
        },
      })
      await broadcaster.start()
      isLive.value = true
      streamStore.isBroadcasting = true
      unsubStreamChat = subscribeStreamChat(auth.uid, (list) => {
        streamChatMessages.value = list
      })
      showToast('¡Estás En Vivo! Otros jugadores ya pueden ver tu partida')
    }
  } catch (err) {
    showToast(err.message || 'No se pudo iniciar la transmisión')
  } finally {
    togglingLive.value = false
  }
}

async function stopBroadcast() {
  if (unsubStreamChat) {
    unsubStreamChat()
    unsubStreamChat = null
  }
  if (broadcaster) {
    await broadcaster.stop().catch(() => {})
    broadcaster = null
  }
  isLive.value = false
  liveViewerCount.value = 0
  streamChatMessages.value = []
  streamStore.isBroadcasting = false
  streamStore.myViewerCount = 0
}

function startPlayTimerIfNeeded() {
  if (!countedPlay) {
    countedPlay = true
    stats.trackPlayStart(props.game).catch(() => {})
  }
  if (!playStartMs) {
    playStartMs = Date.now()
    statsInterval = setInterval(() => {
      flushPlaytime()
    }, 60000)
  }
}

function flushPlaytime() {
  if (!playStartMs) return
  const now = Date.now()
  const elapsedSec = Math.floor((now - playStartMs) / 1000)
  if (elapsedSec >= 5) {
    playStartMs = now
    stats.trackPlayTime(props.game, elapsedSec).catch(() => {})
  }
}

async function handleIframeMessage(ev) {
  if (!ev.data) return
  if (ev.data.type === 'ejs-loading-core') {
    loadStage.value = `Preparando motor ${activeCore.value}...`
    loadPercent.value = Math.max(loadPercent.value, 78)
  } else if (ev.data.type === 'ejs-ready') {
    loadStage.value = `Descargando núcleo ${activeCore.value} y arrancando ROM...`
    loadPercent.value = Math.max(loadPercent.value, 88)
  } else if (ev.data.type === 'ejs-boot-status' && ev.data.text) {
    loadStage.value = ev.data.text
    loadPercent.value = Math.min(97, Math.max(loadPercent.value, 92))
  } else if (ev.data.type === 'ejs-needs-tap') {
    needsUserTapToBoot.value = true
    loadStage.value = 'Toca el botón para iniciar el juego'
    loadPercent.value = 95
  } else if (ev.data.type === 'ejs-started') {
    loadPercent.value = 100
    loadStage.value = '¡Juego listo!'
    needsUserTapToBoot.value = false
    startPlayTimerIfNeeded()
    setTimeout(() => {
      isBooting.value = false
      startHost2PBridgeIfNeeded()
    }, 350)
  } else if (ev.data.type === 'ejs-netplay-modal') {
    netplayModalOpen.value = Boolean(ev.data.open)
  } else if (ev.data.type === 'ejs-netplay-status') {
    netplayAutoState.value = ev.data.state || 'idle'
    netplayAutoDetail.value = ev.data.detail || ''
    if (ev.data.detail) showToast(ev.data.detail)
  } else if (ev.data.type === 'ejs-save-data' && ev.data.state) {
    const res = await library.saveGameQuickState(props.game.id, ev.data.state)
    hasQuickSave.value = true
    showToast(res.note)
  } else if (ev.data.type === 'ejs-toast' && ev.data.text) {
    showToast(ev.data.text)
  }
}

async function downloadRomBlobWithProgress(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)

  const total = Number(res.headers.get('content-length')) || props.game.sizeBytes || 0
  if (!res.body || typeof res.body.getReader !== 'function') {
    const blob = await res.blob()
    loadPercent.value = 72
    return blob
  }

  const reader = res.body.getReader()
  const chunks = []
  let received = 0

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.byteLength
    if (total > 0) {
      const ratio = Math.min(1, received / total)
      loadPercent.value = Math.round(10 + ratio * 62)
      loadDetail.value = `${formatBytes(received)} / ${formatBytes(total)}`
    } else {
      loadPercent.value = Math.min(72, loadPercent.value + 4)
      loadDetail.value = formatBytes(received)
    }
  }

  return new Blob(chunks, { type: 'application/octet-stream' })
}

onMounted(async () => {
  window.addEventListener('message', handleIframeMessage)

  // Vigilar mandos Bluetooth / USB en tiempo real
  unwatchGamepads = watchGamepads((pads) => {
    const prevCount = connectedGamepads.value.length
    connectedGamepads.value = pads
    if (pads.length > 0 && prevCount === 0) {
      touchControlsOverride.value = null
      iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-set-native-pad', visible: false }, '*')
      showToast(`Mando conectado (${pads[0].name}) · Controles ocultos`)
    } else if (pads.length === 0 && prevCount > 0) {
      touchControlsOverride.value = null
      if (effectiveControlMode.value === 'native') {
        iframeRef.value?.contentWindow?.postMessage({ type: 'ejs-set-native-pad', visible: true }, '*')
      }
      showToast('Mando desconectado · Controles táctiles restaurados')
    }
  })

  // Mantener pantalla encendida (ideal al jugar con mando Bluetooth sin tocar la pantalla)
  try {
    if ('wakeLock' in navigator && typeof navigator.wakeLock.request === 'function') {
      wakeLockSentinel = await navigator.wakeLock.request('screen')
    }
  } catch {}
  skipTimer = setTimeout(() => {
    showSkipBootBtn.value = true
  }, 11000)

  if (isNetplay2PSession.value && effectiveNetplayUrl.value) {
    loadStage.value = 'Verificando servidor Render 2P...'
    lobby.wakeNetplayServer(false)
  }

  // 1. Revisar Bóveda Offline fijada (prioridad máxima)
  const offlineRec = await getOfflineRomRecord(props.game.id).catch(() => null)
  if (offlineRec?.romBlob) {
    loadStage.value = 'Leyendo desde Bóveda Offline...'
    loadPercent.value = 72
    loadDetail.value = formatBytes(offlineRec.sizeBytes)
    const romObjUrl = URL.createObjectURL(offlineRec.romBlob)
    createdBlobUrls.push(romObjUrl)
    resolvedRomUrl.value = romObjUrl
    if (offlineRec.biosBlob) {
      const biosObjUrl = URL.createObjectURL(offlineRec.biosBlob)
      createdBlobUrls.push(biosObjUrl)
      resolvedBiosUrl.value = biosObjUrl
    }
    romLoadSource.value = 'offline'
  } else if (props.game.isLocal || props.game.romUrl.startsWith('blob:')) {
    // 2. ROM local cargada por el usuario
    loadStage.value = 'Preparando ROM local...'
    loadPercent.value = 72
    resolvedRomUrl.value = props.game.romUrl
    resolvedBiosUrl.value = props.game.biosUrl || ''
    romLoadSource.value = 'local'
  } else {
    // 3. Revisar Caché Automático del Navegador (evita volver a descargar desde Cloudflare R2)
    const cachedRec = await getCachedRom(props.game.id, props.game.romUrl).catch(() => null)
    if (cachedRec?.romBlob) {
      loadStage.value = 'Cargando desde caché del navegador (0 MB)...'
      loadPercent.value = 74
      loadDetail.value = `${formatBytes(cachedRec.sizeBytes)} · Caché`
      const romObjUrl = URL.createObjectURL(cachedRec.romBlob)
      createdBlobUrls.push(romObjUrl)
      resolvedRomUrl.value = romObjUrl
      if (cachedRec.biosBlob) {
        const biosObjUrl = URL.createObjectURL(cachedRec.biosBlob)
        createdBlobUrls.push(biosObjUrl)
        resolvedBiosUrl.value = biosObjUrl
      } else {
        resolvedBiosUrl.value = props.game.biosUrl || ''
      }
      romLoadSource.value = 'cache'
    } else {
      // 4. Primera descarga desde R2 + guardado automático en IndexedDB para futuras sesiones
      loadStage.value = 'Descargando ROM desde la nube...'
      loadPercent.value = 10
      try {
        const romBlob = await downloadRomBlobWithProgress(props.game.romUrl)
        let biosBlob = null
        if (props.game.biosUrl) {
          try {
            const bRes = await fetch(props.game.biosUrl)
            if (bRes.ok) biosBlob = await bRes.blob()
          } catch {}
        }

        const romObjUrl = URL.createObjectURL(romBlob)
        createdBlobUrls.push(romObjUrl)
        resolvedRomUrl.value = romObjUrl

        if (biosBlob) {
          const biosObjUrl = URL.createObjectURL(biosBlob)
          createdBlobUrls.push(biosObjUrl)
          resolvedBiosUrl.value = biosObjUrl
        } else {
          resolvedBiosUrl.value = props.game.biosUrl || ''
        }

        // Guarda en caché del navegador en segundo plano sin frenar el arranque
        putCachedRom({
          id: props.game.id,
          title: props.game.title,
          system: props.game.system,
          fileName: originalFileName.value,
          romUrl: props.game.romUrl,
          romBlob,
          biosBlob,
        })
          .then(() => library.refreshOfflineStatus())
          .catch(() => {})
      } catch {
        resolvedRomUrl.value = props.game.romUrl
        resolvedBiosUrl.value = props.game.biosUrl || ''
      }
      romLoadSource.value = 'cloud'
    }
  }

  loadStage.value = `Cargando núcleo ${activeCore.value}...`
  loadPercent.value = 78

  const existing = await library.loadBestQuickState(props.game.id).catch(() => null)
  hasQuickSave.value = Boolean(existing?.state)
  readyToMount.value = true
})

onUnmounted(() => {
  if (unwatchGamepads) unwatchGamepads()
  if (wakeLockSentinel) {
    wakeLockSentinel.release?.().catch(() => {})
    wakeLockSentinel = null
  }
  flushPlaytime()
  stopBroadcast()
  stopHost2PBridge()
  clearInterval(statsInterval)
  window.removeEventListener('message', handleIframeMessage)
  clearTimeout(toastTimer)
  clearTimeout(skipTimer)
  for (const u of createdBlobUrls) URL.revokeObjectURL(u)
})

async function handleExit() {
  flushPlaytime()
  await stopBroadcast()
  await stopHost2PBridge()
  if (activeRoom.value && lobby.isHostOfActiveRoom) {
    await lobby.markActiveRoomOpen()
  }
  emit('close')
}

function cycleCrtOverlay() {
  const order = ['off', 'light', 'strong']
  const next = order[(order.indexOf(prefs.value.crtOverlay) + 1) % order.length]
  library.updateEmuPrefs({ crtOverlay: next })
}

// FIX v0.13: Cambio en vivo entre Carcasa / Clásica (EJS) / Limpia SIN reiniciar ni perder la partida
function setControlMode(mode) {
  touchControlsOverride.value = mode === 'atlas' ? true : mode === 'clean' ? false : null
  library.updateEmuPrefs({ controlMode: mode })
  initialHideNativePad.value = mode !== 'native'
  iframeRef.value?.contentWindow?.postMessage(
    { type: 'ejs-set-native-pad', visible: mode === 'native' },
    '*'
  )
  showToast(
    mode === 'atlas'
      ? 'Carcasa Atlas activada (sin reiniciar)'
      : mode === 'native'
        ? 'Controles clásicos EmulatorJS activados'
        : 'Vista limpia activada'
  )
}

function toggleNativeMenuForAdmin(enabled) {
  library.updateEmuPrefs({ showNativeMenu: enabled })
  reloadCounter.value++
}

function setVsync(mode) {
  activeVsync.value = mode
  library.updateEmuPrefs({ vsync: mode })
  isBooting.value = true
  reloadCounter.value++
}

function applyWebGLShader(shaderId) {
  activeShader.value = shaderId
  library.updateEmuPrefs({ shader: shaderId })
  isBooting.value = true
  reloadCounter.value++
}

function switchCore(coreId) {
  activeCore.value = coreId
  if (library.isAdmin) {
    library.saveGameAsAdmin(props.game, { core: coreId }).catch(() => {})
  }
  isBooting.value = true
  reloadCounter.value++
}

function restartEmulator() {
  isBooting.value = true
  loadStage.value = 'Reiniciando consola...'
  loadPercent.value = 72
  netplayAutoState.value = 'idle'
  reloadCounter.value++
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    containerRef.value?.requestFullscreen?.()
  } else {
    document.exitFullscreen?.()
  }
}

const crtLabel = computed(() => {
  if (prefs.value.crtOverlay === 'strong') return 'CRT+'
  if (prefs.value.crtOverlay === 'light') return 'CRT'
  return 'Off'
})
</script>

<template>
  <div ref="containerRef" class="fixed inset-0 z-50 flex flex-col bg-black">
    <!-- BARRA ULTRA DELGADA (36px) Y OCULTABLE -->
    <header
      v-if="!hudCollapsed"
      class="relative z-30 flex h-9 items-center justify-between gap-1 border-b border-zinc-800/80 bg-zinc-950/95 px-2 sm:px-3"
    >
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="h-2 w-2 rounded-full bg-cyan-400 shrink-0"></span>
        <h2 class="text-xs font-bold text-white truncate">{{ game.title }}</h2>
        <span
          v-if="romLoadSource === 'offline'"
          class="hidden md:inline-flex items-center gap-0.5 rounded bg-emerald-500/20 px-1 py-0.2 text-[9px] font-bold text-emerald-300 shrink-0"
        >
          <WifiOff class="h-2.5 w-2.5" /> OFFLINE
        </span>
        <span
          v-else-if="romLoadSource === 'cache'"
          class="hidden md:inline-flex items-center gap-0.5 rounded bg-cyan-500/15 px-1 py-0.2 text-[9px] font-bold text-cyan-300 shrink-0"
          title="Cargado instantáneamente desde caché del navegador"
        >
          <HardDrive class="h-2.5 w-2.5" /> CACHÉ
        </span>

        <!-- BOTÓN 1-TOQUE NETPLAY -->
        <button
          v-if="isNetplay2PSession"
          @click="triggerOpenNetplay"
          :disabled="isBooting"
          :class="[
            'flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] sm:text-[11px] font-black shadow hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0 transition',
            netplayAutoState === 'ready'
              ? 'bg-emerald-500 text-zinc-950 shadow-emerald-500/30'
              : 'bg-gradient-to-r from-fuchsia-600 to-cyan-500 text-white shadow-fuchsia-600/30',
          ]"
          title="Abrir o revisar ventana Netplay 2P"
        >
          <Loader2 v-if="netplayAutoState === 'working'" class="h-3 w-3 animate-spin" />
          <CheckCircle2 v-else-if="netplayAutoState === 'ready'" class="h-3 w-3" />
          <Globe v-else class="h-3 w-3" />
          <span>
            {{
              netplayAutoState === 'working'
                ? 'Conectando...'
                : netplayAutoState === 'ready'
                  ? '2P Activo'
                  : 'Conectar 2P'
            }}
          </span>
        </button>

        <!-- Código de sala + botón cerrar rápido para Host/Admin -->
        <div v-if="activeRoom" class="flex items-center gap-0.5 shrink-0">
          <button
            @click="copyRoomCode"
            :class="[
              'flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-black cursor-pointer transition',
              isDirectHost2PSession && connectedP2Guests.length
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                : 'border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-200',
            ]"
            title="Copiar código de sala"
          >
            <Users class="h-3 w-3" />
            <span>{{ activeRoom.code }}</span>
            <span v-if="isDirectHost2PSession" class="hidden sm:inline font-semibold">
              · {{ connectedP2Guests.length ? `P2: ${connectedP2Guests[0].displayName}` : 'Esperando P2' }}
            </span>
            <Check v-if="copiedRoom" class="h-2.5 w-2.5 text-emerald-300" />
            <Copy v-else class="h-2.5 w-2.5" />
          </button>

          <button
            v-if="lobby.canCloseRoom(activeRoom)"
            @click="handleCloseRoomFromGame"
            class="rounded-md border border-red-500/40 bg-red-500/15 p-1 text-red-300 hover:bg-red-500/30 cursor-pointer"
            title="Cerrar esta sala 2P definitivamente"
          >
            <Trash2 class="h-3 w-3" />
          </button>
        </div>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <!-- Indicador Mando Bluetooth + Botón 1-toque Mostrar/Ocultar controles en pantalla -->
        <button
          v-if="hasBluetoothGamepad || library.deviceProfile.isTouch"
          @click="toggleTouchControlsOverlay"
          :class="[
            'flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition cursor-pointer shrink-0',
            hasBluetoothGamepad && !showTouchShellControls
              ? 'border-sky-400/60 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
              : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-cyan-300',
          ]"
          :title="hasBluetoothGamepad ? `${activeGamepadName} conectado — Toca para mostrar u ocultar mando táctil` : 'Mostrar u ocultar mando en pantalla'"
        >
          <Bluetooth v-if="hasBluetoothGamepad" class="w-3.5 h-3.5 text-sky-400" />
          <EyeOff v-else-if="showTouchShellControls" class="w-3.5 h-3.5" />
          <Gamepad2 v-else class="w-3.5 h-3.5 text-cyan-400" />
          <span class="hidden sm:inline">
            {{ showTouchShellControls ? 'Ocultar mando' : 'Mostrar mando' }}
          </span>
        </button>

        <!-- Botón Transmitir En Vivo (solo si Admin habilitó Streaming) -->
        <button
          v-if="lobby.canUseStreaming"
          @click="toggleLiveBroadcast"
          :disabled="togglingLive || isBooting"
          :class="[
            'flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition cursor-pointer disabled:opacity-40',
            isLive
              ? 'border-rose-400 bg-rose-600 text-white shadow shadow-rose-600/40'
              : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-rose-500/50 hover:text-rose-300',
          ]"
          :title="isLive ? 'Detener transmisión en vivo' : 'Transmitir esta partida en vivo'"
        >
          <Radio :class="['w-3.5 h-3.5', isLive ? 'animate-pulse' : '']" />
          <span class="hidden sm:inline">{{ isLive ? 'LIVE' : 'Transmitir' }}</span>
          <span v-if="isLive" class="inline-flex items-center gap-0.5 text-[10px]">
            <Eye class="h-3 w-3" />{{ liveViewerCount }}
          </span>
        </button>

        <!-- Botón Chat En Partida (solo cuando 2P o Streaming está habilitado) -->
        <button
          v-if="lobby.canSeeMultiplayer || lobby.canUseStreaming"
          @click="toggleChatPanel"
          :class="[
            'relative flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold cursor-pointer transition',
            showChat
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
              : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-cyan-300',
          ]"
          title="Abrir chat sin salir del juego"
        >
          <MessageSquare class="w-3.5 h-3.5" />
          <span class="hidden md:inline">Chat</span>
          <span
            v-if="unreadChatCount"
            class="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[9px] font-black text-white"
          >
            {{ unreadChatCount > 9 ? '9+' : unreadChatCount }}
          </span>
        </button>

        <button
          @click="triggerQuickSave"
          class="flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/35 px-1.5 sm:px-2 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
          title="Guardar partida"
        >
          <Save class="w-3.5 h-3.5" />
          <span class="hidden lg:inline">Guardar</span>
        </button>

        <button
          @click="triggerQuickLoad"
          :class="[
            'flex items-center gap-1 rounded-md border px-1.5 sm:px-2 py-1 text-[11px] font-bold cursor-pointer',
            hasQuickSave ? 'bg-amber-500/15 border-amber-500/35 text-amber-300' : 'bg-zinc-900 border-zinc-800 text-zinc-500',
          ]"
          title="Cargar partida"
        >
          <FolderOpen class="w-3.5 h-3.5" />
          <span class="hidden lg:inline">Cargar</span>
        </button>

        <button
          @click="toggleMute"
          class="rounded-md bg-zinc-900 border border-zinc-800 p-1 text-zinc-300 hover:text-white cursor-pointer"
          :title="isMuted ? 'Activar sonido' : 'Silenciar'"
        >
          <VolumeX v-if="isMuted" class="w-3.5 h-3.5 text-rose-400" />
          <Volume2 v-else class="w-3.5 h-3.5 text-cyan-400" />
        </button>

        <button
          @click="cycleCrtOverlay"
          class="hidden xl:flex items-center gap-1 rounded-md bg-zinc-900 border border-zinc-800 px-2 py-1 text-[11px] font-bold text-zinc-300 hover:text-cyan-300 cursor-pointer"
        >
          <Tv class="w-3.5 h-3.5" /> {{ crtLabel }}
        </button>

        <button
          @click="showSettings = !showSettings; if (showSettings) showChat = false"
          :class="[
            'rounded-md border p-1 cursor-pointer',
            showSettings ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200' : 'border-zinc-800 bg-zinc-900 text-zinc-200',
          ]"
          title="Ajustes"
        >
          <SlidersHorizontal class="w-3.5 h-3.5" />
        </button>

        <button
          @click="toggleFullscreen"
          class="hidden sm:block rounded-md bg-zinc-900 border border-zinc-800 p-1 text-zinc-300 hover:text-white cursor-pointer"
          title="Pantalla completa"
        >
          <Maximize2 class="w-3.5 h-3.5" />
        </button>

        <button
          @click="hudCollapsed = true; showSettings = false; showChat = false"
          class="rounded-md bg-zinc-900 border border-zinc-800 p-1 text-zinc-300 hover:text-cyan-300 cursor-pointer"
          title="Ocultar barra para más pantalla"
        >
          <ChevronUp class="w-3.5 h-3.5" />
        </button>

        <button
          @click="handleExit"
          class="rounded-md bg-red-600/90 px-2 py-1 text-[11px] font-bold text-white hover:bg-red-500 cursor-pointer flex items-center"
          title="Salir del juego"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
    </header>

    <!-- Pastilla flotante cuando la barra está oculta -->
    <div
      v-else
      class="fixed top-1.5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5"
    >
      <button
        @click="hudCollapsed = false"
        class="flex items-center gap-1 rounded-full border border-white/15 bg-zinc-950/85 px-3 py-0.5 text-[10px] font-bold text-zinc-300 hover:bg-zinc-900 hover:text-cyan-300 transition cursor-pointer"
      >
        <ChevronDown class="h-3 w-3" /> Menú
      </button>
      <button
        v-if="!showTouchShellControls && (hasBluetoothGamepad || library.deviceProfile.isTouch)"
        @click="toggleTouchControlsOverlay"
        class="flex items-center gap-1 rounded-full border border-sky-400/40 bg-zinc-950/85 px-2.5 py-0.5 text-[10px] font-bold text-sky-300 hover:bg-zinc-900 transition cursor-pointer"
        title="Volver a mostrar el mando en pantalla"
      >
        <Gamepad2 class="h-3 w-3" /> Mando
      </button>
      <button
        v-if="auth.canAccessCloudCatalog && unreadChatCount"
        @click="hudCollapsed = false; toggleChatPanel()"
        class="flex items-center gap-1 rounded-full bg-fuchsia-600 px-2.5 py-0.5 text-[10px] font-black text-white shadow cursor-pointer"
      >
        <MessageSquare class="h-3 w-3" /> {{ unreadChatCount }}
      </button>
    </div>

    <!-- Barra discreta de estado Netplay con botón rápido Reanudar por si el emulador pausó -->
    <div
      v-if="isNetplay2PSession && !isBooting && showNetplayTip && !hudCollapsed"
      class="relative z-20 flex items-center justify-between gap-2 border-b border-fuchsia-500/30 bg-fuchsia-950/75 px-3 py-1 text-[11px] text-fuchsia-100"
    >
      <p class="truncate">
        <strong class="text-cyan-300">Netplay ({{ activeRoom.code }}):</strong>
        {{
          netplayAutoDetail ||
          (lobby.adminAutoNetplay
            ? lobby.isHostOfActiveRoom
              ? 'Abriendo ventana Netplay...'
              : `Buscando sala ${activeRoom.code} de ${activeRoom.hostName}...`
            : lobby.isHostOfActiveRoom
              ? `Toca "Conectar 2P" arriba → Crear sala (${activeRoom.code}).`
              : `Toca "Conectar 2P" arriba → Unirse a ${activeRoom.code}.`)
        }}
      </p>
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          @click="triggerResumeGame"
          class="rounded bg-zinc-900/90 border border-fuchsia-400/40 px-2 py-0.5 text-[10px] font-bold text-cyan-300 hover:bg-zinc-800 cursor-pointer"
          title="Cierra el diálogo Netplay y reanuda el juego"
        >
          Reanudar
        </button>
        <button @click="showNetplayTip = false" class="text-fuchsia-300 hover:text-white cursor-pointer">
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>

    <div
      v-if="toastMsg"
      class="pointer-events-none fixed top-11 left-1/2 z-50 -translate-x-1/2 rounded-full border border-cyan-400/40 bg-zinc-950/95 px-4 py-1 text-xs font-bold text-cyan-300 shadow-lg"
    >
      {{ toastMsg }}
    </div>

    <!-- ÁREA DE JUEGO: UN SOLO <ConsoleShell> + UN SOLO <iframe> (CERO recargas al cambiar controles o rotar) -->
    <div class="relative flex-1 min-h-0 flex items-center justify-center bg-black overflow-hidden">
      <ConsoleShell
        :game="game"
        :spacing="prefs.buttonSpacing || 'wide'"
        :button-size="prefs.buttonSize || 'comfort'"
        :opacity="Number(prefs.controlsOpacity || 80)"
        :haptics="prefs.haptics !== false"
        :show-controls="useAtlasShell"
        @input="forwardShellInput"
      >
        <div
          :class="[
            'relative h-full bg-black overflow-hidden',
            prefs.aspectRatio === '4:3' ? 'w-full sm:w-auto sm:aspect-[4/3] max-w-full' : 'w-full',
          ]"
        >
          <iframe
            v-if="readyToMount"
            ref="iframeRef"
            :key="reloadCounter"
            :srcdoc="iframeHtml"
            class="h-full w-full border-0"
            allow="autoplay; fullscreen; gamepad"
          ></iframe>
          <!-- Oculta el oscurecimiento CRT cuando el popup de Netplay está abierto -->
          <div v-if="!netplayModalOpen && prefs.crtOverlay === 'light'" class="pointer-events-none absolute inset-0 crt-scanlines-light crt-vignette"></div>
          <div v-if="!netplayModalOpen && prefs.crtOverlay === 'strong'" class="pointer-events-none absolute inset-0 crt-scanlines-strong crt-vignette"></div>
        </div>
      </ConsoleShell>

      <!-- PANTALLA DE CARGA ÚNICA -->
      <transition name="fade">
        <div
          v-if="isBooting"
          class="absolute inset-0 z-20 flex flex-col items-center justify-center bg-zinc-950 p-6 text-center"
        >
          <div
            v-if="game.cover"
            class="pointer-events-none absolute inset-0 opacity-20 bg-cover bg-center blur-xl scale-110"
            :style="{ backgroundImage: `url(${game.cover})` }"
          ></div>

          <div class="relative z-10 flex flex-col items-center max-w-sm w-full space-y-5">
            <div class="relative">
              <div class="h-36 w-28 overflow-hidden rounded-2xl border-2 border-cyan-400/50 bg-zinc-900 shadow-2xl shadow-cyan-500/20 flex items-center justify-center">
                <img v-if="game.cover" :src="game.cover" :alt="game.title" class="h-full w-full object-cover" />
                <Gamepad2 v-else class="h-12 w-12 text-cyan-400" />
              </div>
              <div class="absolute -bottom-3 -right-3 flex h-9 w-9 items-center justify-center rounded-full border border-cyan-400/50 bg-zinc-950 shadow-lg">
                <Loader2 class="h-5 w-5 text-cyan-400 animate-spin" />
              </div>
            </div>

            <div class="space-y-1">
              <div class="flex items-center justify-center gap-1.5">
                <span class="rounded-full border border-cyan-500/30 bg-cyan-500/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                  {{ systemLabel }}
                </span>
                <span
                  v-if="activeRoom"
                  class="rounded-full border border-fuchsia-500/40 bg-fuchsia-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-fuchsia-200"
                >
                  Sala 2P · {{ activeRoom.code }}
                </span>
              </div>
              <h3 class="text-xl font-black text-white">{{ game.title }}</h3>
            </div>

            <div class="w-full space-y-2">
              <div class="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800 border border-zinc-700">
                <div
                  class="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-fuchsia-500 transition-all duration-300"
                  :style="{ width: `${loadPercent}%` }"
                ></div>
              </div>
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="truncate font-semibold text-cyan-300">{{ loadStage }}</span>
                <span class="shrink-0 font-mono text-zinc-400">{{ loadDetail || `${loadPercent}%` }}</span>
              </div>
            </div>

            <button
              v-if="needsUserTapToBoot"
              @click="forceStartFromOverlay"
              class="flex items-center gap-2 rounded-xl bg-cyan-400 px-6 py-2.5 text-sm font-black text-zinc-950 hover:bg-cyan-300 shadow-lg shadow-cyan-500/25 cursor-pointer"
            >
              <Play class="h-4 w-4 fill-current" /> Iniciar Consola
            </button>

            <p class="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-[11px] text-zinc-400 leading-relaxed">
              💡 {{ randomTip }}
            </p>

            <button
              v-if="showSkipBootBtn"
              @click="isBooting = false; startPlayTimerIfNeeded(); startHost2PBridgeIfNeeded()"
              class="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-bold text-zinc-200 hover:border-cyan-400 hover:text-cyan-300 transition cursor-pointer"
            >
              Mostrar pantalla del juego ahora
            </button>
          </div>
        </div>
      </transition>

      <!-- PANEL FLOTANTE DE CHAT DENTRO DEL JUEGO -->
      <aside
        v-if="showChat"
        class="absolute top-2 right-2 bottom-2 z-30 flex w-80 max-w-[92vw] flex-col rounded-2xl border border-zinc-800 bg-zinc-950/95 p-3.5 bg-zinc-950/98 shadow-2xl"
      >
        <div class="flex items-center justify-between border-b border-zinc-800 pb-2 mb-2.5 shrink-0">
          <h3 class="text-xs font-bold text-white flex items-center gap-1.5">
            <MessageSquare class="h-4 w-4 text-cyan-400" /> {{ activeChatContext.title }}
          </h3>
          <button @click="showChat = false" class="text-zinc-400 hover:text-white cursor-pointer">
            <X class="h-4 w-4" />
          </button>
        </div>

        <ChatPanel
          :messages="activeChatContext.messages"
          placeholder="Mensaje rápido..."
          empty-text="Sin mensajes aún. Usa los botones rápidos de abajo."
          @send="activeChatContext.send"
        />
      </aside>

      <!-- PANEL DE AJUSTES DE CONSOLA -->
      <aside
        v-if="showSettings"
        class="absolute top-2 right-2 bottom-2 z-30 w-80 max-w-[92vw] overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-950/95 p-4 bg-zinc-950/98 shadow-2xl space-y-4"
      >
        <div class="flex items-center justify-between border-b border-zinc-800 pb-2">
          <h3 class="text-sm font-bold text-white flex items-center gap-2">
            <SlidersHorizontal class="h-4 w-4 text-cyan-400" /> Ajustes de Consola
          </h3>
          <button @click="showSettings = false" class="text-zinc-400 hover:text-white cursor-pointer">
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="space-y-2">
          <label class="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <Gamepad2 class="h-3.5 w-3.5 text-cyan-400" /> Controles (cambio en vivo)
          </label>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="opt in [
                { id: 'atlas', label: 'Carcasa' },
                { id: 'native', label: 'Clásica' },
                { id: 'clean', label: 'Limpia' },
              ]"
              :key="opt.id"
              @click="setControlMode(opt.id)"
              :class="[
                'rounded-lg py-1.5 text-xs font-bold cursor-pointer transition',
                effectiveControlMode === opt.id ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400',
              ]"
            >
              {{ opt.label }}
            </button>
          </div>

          <div v-if="useAtlasShell" class="space-y-2 pt-1">
            <div class="rounded-lg bg-zinc-900 p-2.5 space-y-1.5">
              <span class="block text-[11px] font-semibold text-zinc-400">Tamaño de botones y cruceta</span>
              <div class="grid grid-cols-3 gap-1">
                <button
                  v-for="sz in [
                    { id: 'compact', label: 'Compacto' },
                    { id: 'comfort', label: 'Cómodo' },
                    { id: 'large', label: 'Grande' },
                  ]"
                  :key="sz.id"
                  @click="library.updateEmuPrefs({ buttonSize: sz.id })"
                  :class="['rounded py-1 text-[11px] font-bold cursor-pointer', (prefs.buttonSize || 'comfort') === sz.id ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-zinc-400']"
                >
                  {{ sz.label }}
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-300">
              <span>Separación A / B</span>
              <div class="flex gap-1">
                <button
                  @click="library.updateEmuPrefs({ buttonSpacing: 'normal' })"
                  :class="['rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer', prefs.buttonSpacing === 'normal' ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-zinc-400']"
                >
                  Normal
                </button>
                <button
                  @click="library.updateEmuPrefs({ buttonSpacing: 'wide' })"
                  :class="['rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer', prefs.buttonSpacing !== 'normal' ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-zinc-400']"
                >
                  Amplia
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-300">
              <span>Opacidad horizontal</span>
              <div class="flex gap-1">
                <button
                  v-for="op in [45, 80, 100]"
                  :key="op"
                  @click="library.updateEmuPrefs({ controlsOpacity: op })"
                  :class="['rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer', Number(prefs.controlsOpacity || 80) === op ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-800 text-zinc-400']"
                >
                  {{ op }}%
                </button>
              </div>
            </div>

            <label class="flex items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-300 cursor-pointer">
              <span>Vibración táctil</span>
              <input
                type="checkbox"
                :checked="prefs.haptics !== false"
                @change="library.updateEmuPrefs({ haptics: $event.target.checked })"
                class="accent-cyan-400"
              />
            </label>
          </div>
        </div>

        <div class="space-y-2">
          <label class="text-xs font-bold uppercase tracking-wider text-zinc-400">Filtro Retro y Pantalla</label>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="opt in [
                { id: 'off', label: 'Off' },
                { id: 'light', label: 'Suave' },
                { id: 'strong', label: 'Intenso' },
              ]"
              :key="opt.id"
              @click="library.updateEmuPrefs({ crtOverlay: opt.id })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', prefs.crtOverlay === opt.id ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
            >
              {{ opt.label }}
            </button>
          </div>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              @click="library.updateEmuPrefs({ aspectRatio: '4:3' })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', prefs.aspectRatio === '4:3' ? 'bg-fuchsia-500 text-white' : 'bg-zinc-900 text-zinc-400']"
            >
              4:3 Clásico
            </button>
            <button
              @click="library.updateEmuPrefs({ aspectRatio: 'full' })"
              :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', prefs.aspectRatio === 'full' ? 'bg-fuchsia-500 text-white' : 'bg-zinc-900 text-zinc-400']"
            >
              Completa
            </button>
          </div>
        </div>

        <div class="space-y-2">
          <label class="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
            <Sparkles class="h-3.5 w-3.5 text-amber-400" /> Estilo Visual
          </label>
          <div class="space-y-1.5">
            <button
              v-for="sh in WEBGL_SHADERS"
              :key="sh.id"
              @click="applyWebGLShader(sh.id)"
              :class="['w-full rounded-xl border p-2 text-left cursor-pointer', activeShader === sh.id ? 'border-cyan-400 bg-cyan-500/10' : 'border-zinc-800 bg-zinc-900/70']"
            >
              <p class="text-xs font-bold text-white">{{ sh.label }}</p>
              <p class="text-[11px] text-zinc-400">{{ sh.desc }}</p>
            </button>
          </div>
        </div>

        <div v-if="library.isAdmin || game.isLocal" class="space-y-3 border-t border-amber-500/30 pt-3">
          <p class="text-[10px] font-bold uppercase tracking-wider text-amber-300">Controles de Administrador</p>

          <label v-if="library.isAdmin" class="flex items-center justify-between rounded-lg bg-zinc-900 px-3 py-2 text-xs text-zinc-300 cursor-pointer">
            <span>Menú interno EmulatorJS</span>
            <input
              type="checkbox"
              :checked="Boolean(prefs.showNativeMenu)"
              @change="toggleNativeMenuForAdmin($event.target.checked)"
              class="accent-amber-400"
            />
          </label>

          <div class="space-y-1.5">
            <label class="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Gauge class="h-3.5 w-3.5 text-cyan-400" /> VSync
            </label>
            <div class="grid grid-cols-2 gap-1.5">
              <button
                @click="setVsync('disabled')"
                :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', activeVsync !== 'enabled' ? 'bg-emerald-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
              >
                Off (Rápido)
              </button>
              <button
                @click="setVsync('enabled')"
                :class="['rounded-lg py-1.5 text-xs font-bold cursor-pointer', activeVsync === 'enabled' ? 'bg-cyan-400 text-zinc-950' : 'bg-zinc-900 text-zinc-400']"
              >
                On
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="text-xs font-bold uppercase tracking-wider text-zinc-400">Núcleo</label>
            <select
              :value="activeCore"
              @change="switchCore($event.target.value)"
              class="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-white"
            >
              <option v-for="c in AVAILABLE_CORES" :key="c.id" :value="c.id">{{ c.label }}</option>
            </select>
          </div>
        </div>

        <button
          @click="restartEmulator"
          class="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
        >
          <RotateCcw class="h-3.5 w-3.5" /> Reiniciar máquina
        </button>
      </aside>
    </div>
  </div>
</template>
