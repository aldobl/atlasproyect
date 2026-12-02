# AtlasProyect v0.4 — Cloud Arcade Cabinet

Portal web estilo plataforma de streaming para emulación arcade y consolas retro, desarrollado con **Vite + Vue 3 + Tailwind CSS + Pinia + EmulatorJS**, respaldado por **Cloudflare R2 + Workers** y desplegable en **GitHub Pages**.

## Novedades v0.4
- **Identidad AtlasProyect + PWA:** Instalable en pantalla de inicio móvil (`manifest.json` + `sw.js`).
- **Panel de Administrador en la nube (R2):**
  - Protegido por `ADMIN_KEY` en tu Cloudflare Worker.
  - Edita títulos, sinopsis, núcleo fijo, VSync por juego, nivel de hardware y visibilidad (Borrador/Publicado).
  - **Subida directa de carátulas a Cloudflare R2:** Las imágenes se comprimen a WebP y quedan guardadas en `covers/` para que todos los jugadores las vean al instante.
- **Bóveda Offline (hasta 3 juegos / 7 días):** Guarda ROM + BIOS en IndexedDB y permite jugar sin internet; las partidas rápidas quedan marcadas como pendientes de sincronizar para la futura fase Firebase.
- **Prefiltro por Hardware:** Clasifica CPU/RAM aproximada del dispositivo (Nivel 1, 2 o 3) con etiquetas de compatibilidad y filtro *"Óptimos para mi equipo"*.
- **Capa de Privacidad / URLs Opacas en Worker:** Opcionalmente activa `STREAM_VIA_WORKER = "true"` y `ACCESS_KEY` para desactivar el enlace público `r2.dev` de tu bucket y entregar todo bajo tokens opacos.

## Variables de tu Cloudflare Worker (`cloudflare/worker.js`)
1. **Binding R2:** `ARCADE_BUCKET` -> Tu bucket de R2.
2. **Variable:** `PUBLIC_R2_URL` -> Tu enlace `https://pub-xxxx.r2.dev` (o déjalo vacío si activas modo privado).
3. **Secreto:** `ADMIN_KEY` -> Clave secreta que elijas para desbloquear el botón **Admin** en la web.
4. *(Opcional privacidad)* **Variable:** `STREAM_VIA_WORKER` = `true` y **Secreto:** `ACCESS_KEY` = tu clave de acceso para jugadores.
