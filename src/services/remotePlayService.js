import {
  resetRoomRtcNode,
  registerRoomGuestRtc,
  updateRoomGuestRtc,
  pushRoomRtcIce,
  subscribeRoomRtcAll,
  subscribeRoomRtcSingle,
  removeRoomGuestRtc,
  publishRoomLiteFrame,
  subscribeRoomLiteFrame,
  pushRoomLiteInput,
  subscribeRoomLiteInputs,
} from './firebaseService'

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
}

/**
 * Motor Host (Jugador 1):
 * - Captura el canvas del emulador a 30 FPS vía WebRTC P2P.
 * - Abre un RTCDataChannel ("p2-inputs") para recibir los botones de Jugador 2 con mínima latencia.
 * - Inyecta los controles de P2 directo al puerto 2 del emulador (player index 1).
 * - Si el Jugador 2 usa Modo Ligero (redes 4G/5G restrictivas), recibe sus botones vía Firebase y envía frames WebP rápidos.
 */
export function createRemotePlayHost({
  roomId,
  getCanvas,
  onRemoteInput,
  onGuestChange = null,
}) {
  const peers = new Map() // guestUid -> { pc, dc, nonce, appliedAnswer, seenIce: Set, name }
  const lastLiteSeq = new Map()
  let mediaStream = null
  let unsubRtc = null
  let unsubLiteInputs = null
  let liteTimer = null
  let hiddenVideo = null
  let helperCanvas = null
  let active = true
  let hasLiteGuest = false

  async function waitForCanvas(timeoutMs = 10000) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      const c = getCanvas?.()
      if (c && c.width > 0 && c.height > 0) return c
      await new Promise((r) => setTimeout(r, 250))
    }
    return getCanvas?.() || null
  }

  function notifyGuestList(rtcMap = {}) {
    if (typeof onGuestChange !== 'function') return
    const guests = Object.values(rtcMap || {})
      .filter(Boolean)
      .map((g) => ({ uid: g.uid, displayName: g.displayName || 'Jugador 2', mode: g.mode || 'webrtc' }))
    onGuestChange(guests)
  }

  function startLiteFrameLoop() {
    if (liteTimer || !mediaStream) return
    hiddenVideo = document.createElement('video')
    hiddenVideo.muted = true
    hiddenVideo.playsInline = true
    hiddenVideo.srcObject = mediaStream
    hiddenVideo.play().catch(() => {})

    helperCanvas = document.createElement('canvas')
    helperCanvas.width = 400
    helperCanvas.height = 300
    const ctx = helperCanvas.getContext('2d')

    liteTimer = setInterval(() => {
      if (!active || !hasLiteGuest || !hiddenVideo || hiddenVideo.readyState < 2) return
      try {
        ctx.drawImage(hiddenVideo, 0, 0, helperCanvas.width, helperCanvas.height)
        const img = helperCanvas.toDataURL('image/webp', 0.5)
        publishRoomLiteFrame(roomId, img)
      } catch {}
    }, 220)
  }

  function stopLiteFrameLoop() {
    if (liteTimer) {
      clearInterval(liteTimer)
      liteTimer = null
    }
    if (hiddenVideo) {
      hiddenVideo.srcObject = null
      hiddenVideo = null
    }
    helperCanvas = null
  }

  async function ensurePeerForGuest(guestUid, gData) {
    if (!active || !mediaStream) return

    let entry = peers.get(guestUid)
    // Si P2 recargó la página, cambia sessionNonce -> recrear peer limpio
    if (entry && gData.sessionNonce && entry.nonce !== gData.sessionNonce) {
      try {
        entry.pc.close()
      } catch {}
      peers.delete(guestUid)
      entry = null
    }

    if (!entry) {
      const pc = new RTCPeerConnection(RTC_CONFIG)
      // Canal de datos ultra rápido para los botones de Jugador 2
      const dc = pc.createDataChannel('p2-inputs', { ordered: true })
      dc.onmessage = (ev) => {
        if (!active) return
        try {
          const msg = JSON.parse(ev.data)
          if (typeof msg.index === 'number' && typeof onRemoteInput === 'function') {
            onRemoteInput({ player: 1, index: msg.index, pressed: Boolean(msg.pressed) })
          }
        } catch {}
      }

      entry = {
        pc,
        dc,
        nonce: gData.sessionNonce || 0,
        appliedAnswer: false,
        seenIce: new Set(),
      }
      peers.set(guestUid, entry)

      for (const track of mediaStream.getTracks()) {
        try {
          if ('contentHint' in track) track.contentHint = 'motion'
        } catch {}
        pc.addTrack(track, mediaStream)
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && active) {
          pushRoomRtcIce(roomId, guestUid, 'hostIce', ev.candidate).catch(() => {})
        }
      }

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          pc.close()
          peers.delete(guestUid)
        }
      }

      try {
        const offer = await pc.createOffer({ offerToReceiveVideo: false, offerToReceiveAudio: false })
        await pc.setLocalDescription(offer)
        await updateRoomGuestRtc(roomId, guestUid, {
          offer: { type: offer.type, sdp: offer.sdp },
        })
      } catch {
        pc.close()
        peers.delete(guestUid)
        return
      }
    }

    if (gData?.answer && !entry.appliedAnswer && entry.pc.signalingState === 'have-local-offer') {
      entry.appliedAnswer = true
      try {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(gData.answer))
      } catch {}
    }

    if (gData?.guestIce && typeof gData.guestIce === 'object') {
      for (const [key, cand] of Object.entries(gData.guestIce)) {
        if (entry.seenIce.has(key) || !cand) continue
        entry.seenIce.add(key)
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(cand))
        } catch {}
      }
    }
  }

  async function start() {
    const canvas = await waitForCanvas()
    if (!canvas || typeof canvas.captureStream !== 'function') {
      throw new Error('No se pudo capturar la pantalla del emulador para Jugador 2.')
    }

    mediaStream = canvas.captureStream(30)
    await resetRoomRtcNode(roomId)

    // Escucha jugadores remotos conectándose a esta sala
    unsubRtc = subscribeRoomRtcAll(roomId, (rtcMap) => {
      if (!active) return
      notifyGuestList(rtcMap)

      const entries = Object.entries(rtcMap || {}).filter(([, v]) => Boolean(v))
      const activeIds = new Set(entries.map(([id]) => id))

      for (const [gid, entry] of peers.entries()) {
        if (!activeIds.has(gid)) {
          try {
            entry.pc.close()
          } catch {}
          peers.delete(gid)
        }
      }

      let needsLite = false
      for (const [gid, gData] of entries) {
        if (gData.mode === 'lite') {
          needsLite = true
        } else {
          ensurePeerForGuest(gid, gData)
        }
      }

      hasLiteGuest = needsLite
      if (needsLite) startLiteFrameLoop()
      else stopLiteFrameLoop()
    })

    // Escucha inputs de respaldo si P2 usa Modo Ligero
    unsubLiteInputs = subscribeRoomLiteInputs(roomId, (inputsMap) => {
      if (!active || !inputsMap) return
      for (const [gid, inp] of Object.entries(inputsMap)) {
        if (!inp || typeof inp.index !== 'number') continue
        if (lastLiteSeq.get(gid) === inp.seq) continue
        lastLiteSeq.set(gid, inp.seq)
        if (typeof onRemoteInput === 'function') {
          onRemoteInput({ player: 1, index: inp.index, pressed: Boolean(inp.pressed) })
        }
      }
    })
  }

  async function stop() {
    active = false
    hasLiteGuest = false
    stopLiteFrameLoop()
    if (unsubRtc) {
      unsubRtc()
      unsubRtc = null
    }
    if (unsubLiteInputs) {
      unsubLiteInputs()
      unsubLiteInputs = null
    }
    for (const entry of peers.values()) {
      try {
        entry.pc.close()
      } catch {}
    }
    peers.clear()
    if (mediaStream) {
      for (const t of mediaStream.getTracks()) t.stop()
      mediaStream = null
    }
    await resetRoomRtcNode(roomId)
  }

  return { start, stop }
}

/**
 * Motor Invitado (Jugador 2):
 * - Recibe la pantalla del Host vía WebRTC a 30 FPS (sin descargar ROM ni abrir Netplay).
 * - Envía los botones de P2 por RTCDataChannel con baja latencia (o vía Firebase en Modo Ligero).
 */
export function createRemotePlayGuest({
  roomId,
  guestUser,
  onVideoStream,
  onLiteFrame,
  onStatusChange,
}) {
  let pc = null
  let dc = null
  let unsubRtc = null
  let unsubLite = null
  let appliedOffer = false
  const seenHostIce = new Set()
  let mode = 'webrtc'
  let stopped = false

  function emitStatus(state, detail = '') {
    if (typeof onStatusChange === 'function') onStatusChange(state, detail)
  }

  async function connectWebRTC() {
    mode = 'webrtc'
    appliedOffer = false
    seenHostIce.clear()
    emitStatus('connecting', 'Conectando directo con el Jugador 1...')

    if (unsubLite) {
      unsubLite()
      unsubLite = null
    }
    if (pc) {
      try {
        pc.close()
      } catch {}
      pc = null
      dc = null
    }

    pc = new RTCPeerConnection(RTC_CONFIG)

    pc.ontrack = (ev) => {
      if (stopped) return
      const stream = ev.streams?.[0] || new MediaStream([ev.track])
      emitStatus('connected-webrtc', '2P Directo HD · Controles activos')
      if (typeof onVideoStream === 'function') onVideoStream(stream)
    }

    pc.ondatachannel = (ev) => {
      if (stopped) return
      dc = ev.channel
      dc.onopen = () => {
        emitStatus('connected-webrtc', '2P Directo HD · Mando P2 conectado')
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && !stopped) {
        pushRoomRtcIce(roomId, guestUser.uid, 'guestIce', ev.candidate).catch(() => {})
      }
    }

    pc.onconnectionstatechange = () => {
      if (stopped || mode !== 'webrtc') return
      if (pc.connectionState === 'connected') {
        emitStatus('connected-webrtc', '2P Directo HD · Controles activos')
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        emitStatus('fallback-suggested', 'Tu red móvil bloqueó P2P directo. Prueba Modo Ligero.')
      }
    }

    await registerRoomGuestRtc(roomId, guestUser, 'webrtc')

    if (unsubRtc) unsubRtc()
    unsubRtc = subscribeRoomRtcSingle(roomId, guestUser.uid, async (data) => {
      if (stopped || mode !== 'webrtc' || !data || !pc) return

      if (data.offer && !appliedOffer) {
        appliedOffer = true
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer))
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          await updateRoomGuestRtc(roomId, guestUser.uid, {
            answer: { type: answer.type, sdp: answer.sdp },
          })
        } catch {
          emitStatus('fallback-suggested', 'No se pudo completar WebRTC. Usa Modo Ligero.')
        }
      }

      if (data.hostIce && typeof data.hostIce === 'object') {
        for (const [key, cand] of Object.entries(data.hostIce)) {
          if (seenHostIce.has(key) || !cand) continue
          seenHostIce.add(key)
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand))
          } catch {}
        }
      }
    })
  }

  async function switchToLiteMode() {
    mode = 'lite'
    emitStatus('connected-lite', '2P Modo Ligero · Controles activos')
    if (pc) {
      try {
        pc.close()
      } catch {}
      pc = null
      dc = null
    }
    if (unsubRtc) {
      unsubRtc()
      unsubRtc = null
    }
    await registerRoomGuestRtc(roomId, guestUser, 'lite')
    if (unsubLite) unsubLite()
    unsubLite = subscribeRoomLiteFrame(roomId, (frame) => {
      if (stopped || !frame?.img) return
      if (typeof onLiteFrame === 'function') onLiteFrame(frame.img)
    })
  }

  function sendInput(index, pressed) {
    if (stopped) return
    if (mode === 'webrtc' && dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify({ index, pressed: Boolean(pressed) }))
        return
      } catch {}
    }
    pushRoomLiteInput(roomId, guestUser.uid, { index, pressed })
  }

  async function stop() {
    stopped = true
    if (unsubRtc) {
      unsubRtc()
      unsubRtc = null
    }
    if (unsubLite) {
      unsubLite()
      unsubLite = null
    }
    if (pc) {
      try {
        pc.close()
      } catch {}
      pc = null
      dc = null
    }
    await removeRoomGuestRtc(roomId, guestUser.uid)
  }

  return { connectWebRTC, switchToLiteMode, sendInput, stop }
}
