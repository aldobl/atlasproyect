# AtlasProyect v0.13 — Netplay Desbloqueado, Cierre de Salas Admin/Host, Cambio de Carcasa en Vivo y Caché Automático de ROMs

## Novedades v0.13
- **Fix definitivo de capa oscura en Netplay (`EmulatorPlayer.vue` + `lobbyStore.js`):**
  - Se eliminaron todos los overrides de `z-index` sobre `.ejs_popup_box` que tapaban el formulario "Crear una Sala".
  - Se desactiva temporalmente el oscurecimiento CRT mientras el modal de Netplay está abierto y se añade botón rápido **Reanudar**.
  - El botón **Probar / Despertar** en Admin ahora valida realmente `/list` en Render y el modo **2P Directo** ya no se revierte ni queda bloqueado por salas viejas.
- **Cerrar Salas 2P para Host o Administrador (`MultiplayerModal.vue` + `App.vue` + `EmulatorPlayer.vue`):**
  - Botón rojo de cierre definitivo disponible en la lista de salas, en Mi Sala, en el banner superior y dentro del emulador.
- **Cambio instantáneo entre Carcasa Atlas ↔ Vista Clásica ↔ Limpia sin reiniciar (`ConsoleShell.vue` + `EmulatorPlayer.vue`):**
  - Un único `<iframe>` persistente que nunca se desmonta al cambiar el tipo de control ni al rotar el teléfono.
- **Caché Automático de ROMs en el navegador (`romCacheService.js`):**
  - Guarda automáticamente hasta 15 ROMs (máx. 150 MB, LRU) en IndexedDB al abrirlas por primera vez para cargar en 0 MB la siguiente sesión, con botón **Vaciar caché** en tu perfil.
