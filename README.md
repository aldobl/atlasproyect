# AtlasProyect v0.5 — Firebase Auth + Multi-Cloudflare R2 + Offline Sync

## Novedades v0.5
- **Firebase Auth + Realtime Database (`src/services/firebaseService.js`):** Inicio de sesión con Google o correo/contraseña, sincronización en la nube de **Mi Lista**, **Recientes** y **Guardados Rápidos** (incluyendo partidas jugadas en modo offline al volver a tener red).
- **Arquitectura Multi-Cloudflare R2 y JSONs:** Conecta tantos Cloudflare Workers (10 GB gratis por cuenta/bucket) y listas JSON como necesites, con filtro por bóveda en la barra superior y edición directa sobre el Worker dueño de cada juego.
- **Cloudflare de fábrica (`src/config/defaultSources.js`):** Preconfigura tus Workers en el código o vía `VITE_DEFAULT_CATALOG_URLS` en GitHub Actions para que todo cargue listo sin pegar URLs.
- **Separación limpia Jugador vs. Admin:** Los jugadores tienen acceso directo a **Cargar ROM** desde su dispositivo, mientras el Admin gestiona servidores Cloudflare/JSON, claves `ADMIN_KEY`, carátulas R2 y borradores desde **Admin**.

## Instalación tras actualizar
Como v0.5 agrega `firebase` a `package.json`, ejecuta una vez:
```bash
npm install
npm run dev
```
