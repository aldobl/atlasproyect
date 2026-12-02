# ARCADEFLIX v0.3.1 — Listo para GitHub Pages / Cloudflare Pages

Portal web estilo Netflix para emulación arcade y consolas retro con **Vite + Vue 3 + Tailwind CSS + Pinia + EmulatorJS**.

## Qué trae esta versión lista para desplegar
- **VSync desactivado por defecto (`vsync: 'disabled'`):** Evita caídas de velocidad en móviles de 90/120 Hz (ideal para Pokémon GBA y arcade).
- **Bloqueo de buscadores (`robots.txt` + `noindex`):** Para mantener tus pruebas fuera de Google.
- **Protección de ROMs en `.gitignore`:** `public/roms/` y `public/covers/` jamás se suben a GitHub.
- **Catálogo por defecto opcional:** Puedes pasar tu Worker por enlace (`?source=https://...`) o configurarlo en GitHub → `Settings -> Secrets and variables -> Actions -> Variables` como `VITE_DEFAULT_CATALOG_URL`.

## Publicar en GitHub Pages
1. Sube este proyecto a un repositorio en GitHub (rama `main`).
2. Ve a **Settings → Pages → Build and deployment → Source** y elige **GitHub Actions**.
3. Espera ~1 minuto y abre tu enlace.
