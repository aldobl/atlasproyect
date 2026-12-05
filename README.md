# AtlasProyect v0.12 — Auto-Netplay en Render + Modal Corregido + 2P Híbrido

## Novedades v0.12
- **Fix definitivo de pantalla negra en Netplay (`EmulatorPlayer.vue`):**
  - Se liberó `.ejs_settings_parent` en sesiones 2P (que EmulatorJS usa para renderizar el modal de Netplay) y se añadió CSS responsivo con scroll para celular.
  - Se añadieron servidores STUN (`EJS_netplayICEServers`) para facilitar la conexión WebRTC entre redes distintas.
- **Auto-Netplay (creación y unión automática):**
  - Al lanzar una sala en modo Render Netplay, P1 rellena automáticamente su nombre + el código `AT-XXXX` y crea la sala; P2 busca automáticamente `AT-XXXX` en la lista con reintentos y pulsa Unirse.
  - Indicador en vivo en la barra superior (`Conectando...` → `2P Activo`) con botón manual **Conectar 2P** de respaldo.
  - Interruptor **Auto-conectar Netplay** controlado exclusivamente por el Administrador en **Admin → Fuentes**.
