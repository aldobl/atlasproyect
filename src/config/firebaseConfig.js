/**
 * Configuración de Firebase para AtlasProyect (Auth + Realtime Database)
 *
 * Puedes llenar estos datos directamente aquí O definirlos como Variables en GitHub Actions:
 *   Settings -> Secrets and variables -> Actions -> Variables
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
}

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
  // 'tu-correo@gmail.com',
]

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL)
}
