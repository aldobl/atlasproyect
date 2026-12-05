/**
 * Servicio de detección de mandos físicos (Bluetooth / USB) vía Gamepad API.
 * En Android/iOS muchos mandos Bluetooth solo aparecen tras pulsar un botón,
 * por eso combinamos eventos nativos + escaneo ligero mientras el emulador está abierto.
 */

export function cleanGamepadName(rawId = '') {
  if (!rawId) return 'Mando externo'
  const clean = String(rawId)
    .replace(/\s*\([^)]*Vendor:[^)]*\)/gi, '')
    .replace(/\s*\(STANDARD GAMEPAD[^)]*\)/gi, '')
    .trim()
  return clean.slice(0, 32) || 'Mando externo'
}

export function getConnectedGamepads() {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return []
  }
  try {
    const raw = navigator.getGamepads() || []
    const list = []
    for (const gp of raw) {
      if (gp && gp.connected) {
        list.push({
          index: gp.index,
          id: gp.id || '',
          name: cleanGamepadName(gp.id),
          buttons: gp.buttons?.length || 0,
        })
      }
    }
    return list
  } catch {
    return []
  }
}

export function watchGamepads(onChange, pollIntervalMs = 1500) {
  let lastSig = ''

  function check() {
    const pads = getConnectedGamepads()
    const sig = pads.map((p) => `${p.index}:${p.id}`).join('|')
    if (sig !== lastSig) {
      lastSig = sig
      onChange(pads)
    }
  }

  const onConnect = () => check()
  const onDisconnect = () => check()

  window.addEventListener('gamepadconnected', onConnect)
  window.addEventListener('gamepaddisconnected', onDisconnect)

  check()
  const timer = setInterval(check, pollIntervalMs)

  return () => {
    clearInterval(timer)
    window.removeEventListener('gamepadconnected', onConnect)
    window.removeEventListener('gamepaddisconnected', onDisconnect)
  }
}
