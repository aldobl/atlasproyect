# AtlasProyect v0.7 — Carcasas de Consola, Pantalla de Carga y Lobby En Vivo

## Novedades v0.7
- **Cero parpadeo de Invitado al recargar:** Splash screen limpio mientras Firebase restaura tu sesión y rol (`browserLocalPersistence`).
- **Carcasas de Consola y Controles Separados (`ConsoleShell.vue`):**
  - Chasis adaptativo por consola (Game Boy, GBA, NES, SNES, Sega, Arcade, PS1) tanto en vertical como en horizontal.
  - Oculta automáticamente botones que no usa el juego (ej. NES/GB solo muestran cruceta + B/A bien separados + Start/Select).
  - El Admin puede personalizar el perfil de botones (`2btn`, `gba`, `3btn`, `4btn`, `arcade4`, `arcade6`) y la carcasa de cada juego en R2.
- **Menú interno de EmulatorJS bloqueado para jugadores:** Oculta el menú hamburguesa/ajustes internos para evitar cambios accidentales; volumen, guardado, CRT y carcasa se manejan desde la barra superior de AtlasProyect.
- **Pantalla de Carga Personalizada con progreso real:** Muestra carátula, spinner, barra de descarga en MB/% y consejos arcade mientras carga la ROM y el motor WebAssembly.
- **Lobby En Vivo para el Administrador (`presence` en Firebase):** Muestra quién está conectado ahora, qué juego está jugando en directo, su dispositivo y la última hora de conexión de cada usuario.
