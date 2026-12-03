/**
 * Configuración de Firebase para AtlasProyect (Auth + Realtime Database)
 *
 * Puedes llenar estos datos directamente aquí O definirlos como Variables en GitHub Actions:
 *   Settings -> Secrets and variables -> Actions -> Variables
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



/**
 * Correos con permisos de Administrador de plataforma (pueden añadir/quitar
 * múltiples Cloudflare Workers y catálogos JSON en Firebase para todos los jugadores).
 */
const envEmails = (import.meta.env.VITE_ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)

export const ADMIN_EMAILS = [
  ...envEmails,
  // También puedes escribir tu correo directo aquí entre comillas:
  'bustoslizana@gmail.com',
]

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL)
}
