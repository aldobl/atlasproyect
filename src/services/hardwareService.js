export function detectDeviceProfile() {
  const cores = navigator.hardwareConcurrency || 4
  const ramGb = navigator.deviceMemory || null
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0
  const supportsThreads = typeof SharedArrayBuffer !== 'undefined'

  const ua = navigator.userAgent || ''
  let browser = 'Navegador web'
  let isChromium = false
  let isFirefox = false
  let isSafari = false

  if (/firefox|fxios/i.test(ua)) {
    browser = 'Firefox'
    isFirefox = true
  } else if (/edg/i.test(ua)) {
    browser = 'Edge'
    isChromium = true
  } else if (/opr|opera/i.test(ua)) {
    browser = 'Opera'
    isChromium = true
  } else if (/chrome|crios|chromium/i.test(ua)) {
    browser = navigator.brave ? 'Brave' : 'Chrome'
    isChromium = true
  } else if (/safari/i.test(ua)) {
    browser = 'Safari'
    isSafari = true
  }

  const isStandalone =
    (typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true)) ||
    false

  let gpu = 'WebGL estándar'
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info')
      if (dbg) {
        gpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gpu
      }
    }
  } catch {}

  let tier = 2
  if (ramGb !== null) {
    if (ramGb >= 6 && cores >= 6) tier = 3
    else if (ramGb >= 4 && cores >= 4) tier = 2
    else tier = 1
  } else {
    tier = cores >= 8 ? 3 : cores >= 4 ? 2 : 1
  }

  const label =
    tier === 3
      ? 'Potente (Nivel 3)'
      : tier === 2
        ? 'Intermedio (Nivel 2)'
        : 'Ligero (Nivel 1)'

  let perfTip = ''
  if (isTouch && isFirefox) {
    perfTip = 'Para máxima fluidez en juegos exigentes, Chrome o Brave instalados como App suelen rendir mejor en Android.'
  } else if (isTouch && !isStandalone) {
    perfTip = 'Instala AtlasProyect como App para ganar pantalla completa y evitar que las pestañas abiertas consuman memoria.'
  } else if (tier === 1) {
    perfTip = 'Modo Ligero recomendado: cierra apps pesadas en segundo plano para mantener 60 FPS estables.'
  }

  return {
    cores,
    ramGb,
    isTouch,
    supportsThreads,
    gpu,
    tier,
    label,
    browser,
    isChromium,
    isFirefox,
    isSafari,
    isStandalone,
    perfTip,
  }
}

export function evaluateGameCompatibility(game, device) {
  const requiredTier = Number(game?.hardwareTier || (game?.system === 'psx' || game?.system === 'n64' ? 3 : 1))
  if (device.tier >= requiredTier) {
    return {
      status: 'optimal',
      badge: 'Óptimo',
      color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
      warning: '',
    }
  }
  if (requiredTier - device.tier === 1) {
    return {
      status: 'moderate',
      badge: 'Exigente',
      color: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
      warning: 'Este título puede exigir más memoria en tu dispositivo, pero puedes probarlo igual.',
    }
  }
  return {
    status: 'heavy',
    badge: 'Pesado',
    color: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
    warning: 'Juego pesado para la memoria estimada de este equipo. Puede cerrarse o ir lento.',
  }
}
