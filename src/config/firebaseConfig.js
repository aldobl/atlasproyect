/**
 * Configuración de Firebase para AtlasProyect v0.6 (Auth + Realtime Database)
 *
 * Pega tus 7 credenciales de Firebase Web aquí O defínelas en GitHub Actions (Variables).
 * IMPORTANTE: Escribe tu correo de Administrador en ADMIN_EMAILS para ver el Panel Admin.
 */
export const firebaseConfig = {

  apiKey: "AIzaSyA5RN0iBksX8izwD9RJWj6cMgmGs8StKOg",

  authDomain: "atlasproyect.firebaseapp.com",

  databaseURL: "https://atlasproyect-default-rtdb.firebaseio.com",

  projectId: "atlasproyect",

  storageBucket: "atlasproyect.firebasestorage.app",

  messagingSenderId: "256334429274",

  appId: "1:256334429274:web:22d2c14e241cfab89cac63",

  measurementId: "G-93R1KGWXDB"

};



const envEmails = (import.meta.env.VITE_ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)

/**
 * Correos con rol de Administrador de AtlasProyect.
 * SOLO estos correos verán el botón Admin, la aprobación de usuarios y la gestión de Workers.
 */
export const ADMIN_EMAILS = Array.from(
  new Set([
    ...envEmails,
    // Escribe tu correo real aquí abajo (en minúsculas) y quita las dos barras // :
    'aldobl@outlook.cl',
  ].map((e) => e.trim().toLowerCase()).filter(Boolean))
)

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL)
}
