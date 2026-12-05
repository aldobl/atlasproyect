# AtlasProyect v0.14 — Fase 1: Rendimiento, Mando Bluetooth, PWA Instalable y Feedback

## Novedades v0.14
- **Detección automática de Mando Bluetooth / USB (`gamepadService.js` + `EmulatorPlayer.vue`):**
  - Al detectar un mando externo, oculta automáticamente los controles táctiles y centra la pantalla sin distracciones.
  - Botón simple de 1 toque (**Mostrar mando / Ocultar mando**) en la barra superior y en el menú flotante para alternar controles sin reiniciar el juego.
  - Activa **Screen Wake Lock** para que la pantalla no se apague jugando con mando Bluetooth.
- **Feature Flags de Admin (`Admin → Plataforma`):**
  - **Streaming En Vivo** desactivado por defecto para ahorrar batería y CPU.
  - **Salas 2P** en modo **Solo Admin (Lab)** por defecto: los jugadores ven una plataforma limpia y rápida, mientras tú pruebas el 2P en privado hasta habilitarlo para todos.
- **Rendimiento y Modo App (PWA):**
  - Service Worker v0.14 con caché permanente de núcleos WebAssembly (`.wasm`) + caché automático de ROMs en IndexedDB.
  - Íconos PWA (`icon-192.png`, `icon-512.png`), botón **Instalar App** y recomendaciones inteligentes según navegador y dispositivo.
  - Reducción de efectos GPU (`backdrop-blur`) durante el juego y modo ligero automático en equipos de gama básica.
- **Logo listo para reemplazar (`BrandLogo.vue`):**
  - Soporta `public/logo.png` en toda la app (Navbar, Splash, Acceso) con respaldo automático a `public/logo.svg`.
- **Buzón de Feedback (`FeedbackModal.vue` + pestaña Feedback en Admin):**
  - Los jugadores pueden reportar fallos, pedir juegos o comentar rendimiento (adjuntando datos del equipo automáticamente).
