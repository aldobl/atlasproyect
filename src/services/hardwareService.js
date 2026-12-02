/**
 * Detecta capacidades aproximadas del dispositivo para prefiltrar y advertir
 * antes de lanzar consolas pesadas (PS1 / N64) en equipos con poca RAM.
 */
export function detectDeviceProfile() {
  const cores = navigator.hardwareConcurrency || 4
  const ramGb = navigator.deviceMemory || null // Chrome/Android/Desktop lo exponen; Safari/Firefox devuelven null
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0
  const supportsThreads = typeof SharedArrayBuffer !== 'undefined'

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
    // Si el navegador oculta RAM (iOS/Firefox), estimamos conservadoramente por núcleos
    tier = cores >= 8 ? 3 : cores >= 4 ? 2 : 1
  }

  const label =
    tier === 3
      ? 'Potente (Nivel 3)'
      : tier === 2
        ? 'Intermedio (Nivel 2)'
        : 'Básico (Nivel 1)'

  return {
    cores,
    ramGb,
    isTouch,
    supportsThreads,
    gpu,
    tier,
    label,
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
