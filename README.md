# AtlasProyect v0.11 — Motor 2P Híbrido Controlado por Admin (Render Netplay / 2P Directo)

## Novedades v0.11
- **Control Híbrido 2P exclusivo del Administrador (`AdminPanelModal.vue` → Fuentes):**
  - El Admin elige desde Firebase (`platform/settings/multiplayerMode`) si toda la plataforma usa **Render Netplay** (60 FPS nativos, audio en ambos equipos, mínimos datos y sin calentar el celular del Host) o **2P Directo WebRTC** (1 clic sin servidor externo).
  - Cero menús técnicos para los jugadores: solo crean o entran a una sala y AtlasProyect aplica automáticamente el motor activo.
- **Botón "Conectar 2P" garantizado en la barra superior (`EmulatorPlayer.vue`):**
  - En modo Render Netplay, un botón directo en la barra superior de AtlasProyect abre el cuadro Netplay de EmulatorJS con 1 toque (resolviendo que la barra interna del emulador se oculte en móvil), mientras mantiene bloqueados los ajustes, trucos y configuraciones peligrosas del emulador.
  - Incluye Auto-Wake y Keep-Alive cada 8 minutos para el servidor Render.
- **Conserva todas las mejoras previas:** Salas persistentes con reconexión automática, pantalla de carga única, Streaming En Vivo con espectador + Modo Ligero, Chat In-Game, Ranking del Salón y Subida directa de ROMs a R2.
