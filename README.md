# AtlasProyect v0.9 — Salas 2P Reales, Streaming En Vivo y Chat en Partida

## Novedades v0.9
- **Multiplayer 2P corregido y con Auto-Wake:**
  - Configura correctamente `window.EJS_netplayServer` y mantiene desbloqueada la barra de Netplay dentro del emulador en sesiones 2P.
  - Despierta automáticamente tu servidor Netplay en Render al abrir el modal de Salas o lanzar 2P y envía pulsos cada 8 minutos durante la partida.
  - Guía integrada de 1 línea para P1 y P2 dentro de la partida y notificación cuando el Host ya lanzó el juego.
- **Chat cómodo y en tiempo real (`ChatPanel.vue`):**
  - Burbujas diferenciadas, hora, auto-scroll y botones de respuesta rápida de 1 toque para celular.
  - Disponible en **Chat General del Salón**, **Chat de Sala 2P**, **Chat de Transmisión En Vivo** y como **panel flotante dentro del emulador** con contador de mensajes sin leer.
- **Ver Partidas En Vivo (`streamService.js` + `SpectatorModal.vue`):**
  - Cualquier jugador puede tocar **Transmitir** dentro de su juego para compartir su pantalla a 24 FPS mediante WebRTC P2P (`canvas.captureStream`) señalizado vía Firebase (sin pagar servidores de video).
  - Incluye respaldo **Modo Ligero** (fotogramas WebP bajo demanda) para redes móviles 4G/5G restrictivas, pantalla completa y chat en directo con los espectadores.
