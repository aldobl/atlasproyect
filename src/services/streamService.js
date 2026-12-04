import {
  startLiveStreamRecord,
  stopLiveStreamRecord,
  subscribeStreamViewers,
  registerStreamViewer,
  updateStreamViewerNode,
  pushStreamIceCandidate,
  subscribeSingleStreamViewer,
  removeStreamViewer,
  publishStreamLiteFrame,
  subscribeStreamLiteFrame,
} from './firebaseService'

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
}

/**
 * Controlador del Emisor (el jugador que transmite su partida desde EmulatorPlayer).
 * Captura el <canvas> del emulador a 24 FPS vía WebRTC P2P y, si algún espectador pide
 * "Modo Ligero" (por redes 4G/5G restrictivas), envía fotogramas WebP livianos bajo demanda.
 */
export function createHostBroadcaster({ hostUser, game, getCanvas, onViewerCountChange = null }) {
  const peers = new Map() // viewerUid -> { pc, appliedAnswer, seenIce: Set }
  let mediaStream = null
  let unsubViewers = null
  let liteTimer = null
  let hiddenVideo = null
  let helperCanvas = null
  let active = true
  let hasLiteViewer = false

  async function waitForCanvas(timeoutMs = 7000) {
    const start = Date.now()
    while (Date.now() - start < timeoutMs) {
      const c = getCanvas?.()
      if (c && c.width > 0 && c.height > 0) return c
      await new Promise((r) => setTimeout(r, 250))
    }
    return getCanvas?.() || null
  }

  function startLiteFrameLoop() {
    if (liteTimer || !mediaStream) return
    hiddenVideo = document.createElement('video')
    hiddenVideo.muted = true
    hiddenVideo.playsInline = true
    hiddenVideo.srcObject = mediaStream
    hiddenVideo.play().catch(() => {})

    helperCanvas = document.createElement('canvas')
    helperCanvas.width = 360
    helperCanvas.height = 270
    const ctx = helperCanvas.getContext('2d')

    liteTimer = setInterval(() => {
      if (!active || !hasLiteViewer || !hiddenVideo || hiddenVideo.readyState < 2) return
      try {
        ctx.drawImage(hiddenVideo, 0, 0, helperCanvas.width, helperCanvas.height)
        const dataUrl = helperCanvas.toDataURL('image/webp', 0.45)
        publishStreamLiteFrame(hostUser.uid, dataUrl)
      } catch {}
    }, 650)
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

  async function ensurePeerForViewer(viewerUid, viewerData) {
    if (!active || !mediaStream) return

    let entry = peers.get(viewerUid)
    if (!entry) {
      const pc = new RTCPeerConnection(RTC_CONFIG)
      entry = { pc, appliedAnswer: false, seenIce: new Set() }
      peers.set(viewerUid, entry)

      for (const track of mediaStream.getTracks()) {
        pc.addTrack(track, mediaStream)
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate && active) {
          pushStreamIceCandidate(hostUser.uid, viewerUid, 'hostIce', ev.candidate).catch(() => {})
        }
      }

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          pc.close()
          peers.delete(viewerUid)
        }
      }

      try {
        const offer = await pc.createOffer({ offerToReceiveVideo: false, offerToReceiveAudio: false })
        await pc.setLocalDescription(offer)
        await updateStreamViewerNode(hostUser.uid, viewerUid, {
          offer: { type: offer.type, sdp: offer.sdp },
        })
      } catch {
        pc.close()
        peers.delete(viewerUid)
        return
      }
    }

    // Aplicar SDP Answer del espectador una vez que llegue
    if (viewerData?.answer && !entry.appliedAnswer && entry.pc.signalingState === 'have-local-offer') {
      entry.appliedAnswer = true
      try {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(viewerData.answer))
      } catch {}
    }

    // Aplicar ICE Candidates del espectador
    if (viewerData?.viewerIce && typeof viewerData.viewerIce === 'object') {
      for (const [key, cand] of Object.entries(viewerData.viewerIce)) {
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
      throw new Error('Tu navegador no pudo capturar el lienzo del juego. Espera a que aparezca la imagen e inténtalo de nuevo.')
    }

    mediaStream = canvas.captureStream(24)
    await startLiveStreamRecord({ hostUser, game })

    unsubViewers = subscribeStreamViewers(hostUser.uid, (viewersMap) => {
      if (!active) return
      const entries = Object.entries(viewersMap || {}).filter(([, v]) => Boolean(v))
      const activeIds = new Set(entries.map(([id]) => id))

      if (typeof onViewerCountChange === 'function') {
        onViewerCountChange(entries.length)
      }

      // Cerrar peers de espectadores que ya salieron
      for (const [vid, entry] of peers.entries()) {
        if (!activeIds.has(vid)) {
          entry.pc.close()
          peers.delete(vid)
        }
      }

      let needsLite = false
      for (const [vid, vData] of entries) {
        if (vData.mode === 'lite') {
          needsLite = true
        } else {
          ensurePeerForViewer(vid, vData)
        }
      }

      hasLiteViewer = needsLite
      if (needsLite) startLiteFrameLoop()
      else stopLiteFrameLoop()
    })
  }

  async function stop() {
    active = false
    hasLiteViewer = false
    stopLiteFrameLoop()
    if (unsubViewers) {
      unsubViewers()
      unsubViewers = null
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
    await stopLiveStreamRecord(hostUser.uid)
  }

  return { start, stop }
}

/**
 * Controlador del Espectador (SpectatorModal.vue).
 * Se conecta vía WebRTC P2P para video fluido (24 FPS) con opción 1-toque a Modo Ligero.
 */
export function createSpectatorClient({
  hostUid,
  viewerUser,
  onStream,
  onLiteFrame,
  onStatusChange,
}) {
  let pc = null
  let unsubViewerNode = null
  let unsubLite = null
  let appliedOffer = false
  const seenHostIce = new Set()
  let mode = 'webrtc'
  let stopped = false

  function emitStatus(state, detail = '') {
    if (typeof onStatusChange === 'function') onStatusChange(state, detail)
  }

  async function startWebRTC() {
    mode = 'webrtc'
    appliedOffer = false
    seenHostIce.clear()
    emitStatus('connecting', 'Negociando video P2P (WebRTC)...')

    if (unsubLite) {
      unsubLite()
      unsubLite = null
    }
    if (pc) {
      pc.close()
      pc = null
    }

    pc = new RTCPeerConnection(RTC_CONFIG)

    pc.ontrack = (ev) => {
      if (stopped) return
      const stream = ev.streams?.[0] || new MediaStream([ev.track])
      emitStatus('live-webrtc', 'En Vivo · Video WebRTC HD')
      if (typeof onStream === 'function') onStream(stream)
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && !stopped) {
        pushStreamIceCandidate(hostUid, viewerUser.uid, 'viewerIce', ev.candidate).catch(() => {})
      }
    }

    pc.onconnectionstatechange = () => {
      if (stopped || mode !== 'webrtc') return
      if (pc.connectionState === 'connected') {
        emitStatus('live-webrtc', 'En Vivo · Video WebRTC HD')
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        emitStatus('fallback-suggested', 'Red móvil/NAT bloqueó P2P. Prueba el Modo Ligero.')
      }
    }

    await registerStreamViewer(hostUid, viewerUser, 'webrtc')

    if (unsubViewerNode) unsubViewerNode()
    unsubViewerNode = subscribeSingleStreamViewer(hostUid, viewerUser.uid, async (data) => {
      if (stopped || mode !== 'webrtc' || !data || !pc) return

      if (data.offer && !appliedOffer) {
        appliedOffer = true
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer))
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          await updateStreamViewerNode(hostUid, viewerUser.uid, {
            answer: { type: answer.type, sdp: answer.sdp },
          })
        } catch {
          emitStatus('fallback-suggested', 'Error WebRTC. Usa Modo Ligero.')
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
    emitStatus('live-lite', 'En Vivo · Modo Ligero (compatible 4G/5G)')
    if (pc) {
      pc.close()
      pc = null
    }
    if (unsubViewerNode) {
      unsubViewerNode()
      unsubViewerNode = null
    }
    await registerStreamViewer(hostUid, viewerUser, 'lite')
    if (unsubLite) unsubLite()
    unsubLite = subscribeStreamLiteFrame(hostUid, (frame) => {
      if (stopped || !frame?.img) return
      if (typeof onLiteFrame === 'function') onLiteFrame(frame.img)
    })
  }

  async function stop() {
    stopped = true
    if (unsubViewerNode) {
      unsubViewerNode()
      unsubViewerNode = null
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
    }
    await removeStreamViewer(hostUid, viewerUser.uid)
  }

  return { startWebRTC, switchToLiteMode, stop }
}
