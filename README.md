# AtlasProyect v0.6 — Acceso Privado por Aprobación + Multi-Cloudflare R2 + Firebase

## Novedades v0.6
- **Separación estricta de roles (`Invitado` / `Pendiente` / `Jugador` / `Admin`):**
  - El botón **Admin**, la gestión de Workers y la edición de fichas quedan 100% ocultos para invitados y jugadores normales.
  - Insignia visible de tu rol actual en la barra superior y en el panel de perfil.
- **Control de acceso por lista blanca y solicitudes (`AccessGateCard.vue` + `AdminPanelModal.vue`):**
  - Los invitados ven una pantalla de acceso privado con opción de iniciar sesión o cargar una ROM local propia.
  - Quien inicie sesión sin invitación previa puede enviar una solicitud con mensaje y queda en revisión en tiempo real.
  - El Administrador puede **pre-autorizar correos** (invitaciones directas) y **aprobar, rechazar o revocar** cuentas desde la pestaña **Usuarios**.
- **Carga automática de Workers en el Hub:** Al iniciar sesión como Admin o Jugador Aprobado, las fuentes de `defaultSources.js` y de Firebase (`platform/sources`) cargan solas de inmediato.

## Configuración rápida
1. Pega tus 7 claves y tu correo en `src/config/firebaseConfig.js` (`ADMIN_EMAILS`).
2. Publica las reglas de `cloudflare/firebase-rtdb-rules.json` en tu Realtime Database reemplazando `TU_CORREO_ADMIN@gmail.com` por tu correo real.
3. Inicia sesión con tu cuenta Admin, abre **Admin → Fuentes R2** y añade tus Workers de Cloudflare (quedan guardados en Firebase para todos tus jugadores aprobados).
