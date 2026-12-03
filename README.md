# AtlasProyect v0.8 — Salas 2P Online, Ranking del Salón, Subida directa a R2 y Pantalla Maximizada

## Novedades v0.8
- **Subida directa de ROMs y BIOS a Cloudflare R2 desde Admin:** Nueva pestaña `Subir ROM` con detección automática de consola, barra de progreso real, carátula opcional y opción de subir como borrador.
- **Estadísticas y Ranking del Salón (`statsStore.js` + `RankingModal.vue`):** Registro automático de partidas y tiempo jugado por usuario y por juego, carrusel **Top del Salón** con medallas `#1/#2/#3` y podio de jugadores.
- **Salas Multijugador 2P (`MultiplayerModal.vue` + `lobbyStore.js`):** Creación de salas en tiempo real vía Firebase, códigos de sala (`AT-XXXX`), enlaces `?join=`, mini chat de coordinación, banner de salas activas en el Hub y configuración global del servidor Netplay WebRTC desde el Panel Admin.
- **Máxima visibilidad de pantalla y controles ergonómicos (`ConsoleShell.vue` + `EmulatorPlayer.vue`):**
  - Barra superior ultra compacta (36px) que se puede ocultar con un toque (modo 100% pantalla).
  - Carcasa rediseñada sin cabeceras ni bordes gruesos que desperdicien espacio.
  - En horizontal, el juego ocupa el 100% de la altura y los controles flotan translúcidos en los costados naturales.
  - Tamaño de botones configurable (`Compacto / Cómodo / Grande`), separación `A/B` amplia y opacidad regulable.
