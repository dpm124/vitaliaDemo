/**
 * Contrato entre la app y el proveedor de backend (cuentas + base de datos).
 *
 * La app solo habla con estas interfaces. Hoy hay dos adaptadores:
 *  - supabase.ts: cuentas y datos en Supabase (el único archivo que importa @supabase/supabase-js)
 *  - local.ts:    sin cuentas, datos en el navegador (modo local y demo)
 *
 * Para cambiar de proveedor (Firebase, Appwrite, PocketBase, un backend propio en Spring Boot…)
 * se escribe otro adaptador que cumpla `Backend` y se elige en backend/index.ts.
 * Guía completa: docs/cambiar-de-proveedor.md
 */

export interface User {
  id: string
  email: string
  name: string
  /** false si la cuenta solo entra con Google (u otro proveedor externo) y no tiene contraseña */
  hasPassword: boolean
}

export type AuthEvent = 'signed_in' | 'signed_out' | 'password_recovery' | 'user_updated' | 'other'

/** Errores normalizados: cada adaptador traduce los de su proveedor a estos códigos */
export type BackendErrorCode =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'rate_limited'
  | 'invalid_code'
  | 'weak_password'
  | 'same_password'
  | 'reauthentication_needed'
  | 'network'
  | 'unknown'

export class BackendError extends Error {
  readonly code: BackendErrorCode
  constructor(code: BackendErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'BackendError'
    this.code = code
  }
}

export type OAuthProvider = 'google'

export interface MfaFactor {
  id: string
  name: string
}

export interface MfaEnrollment {
  id: string
  /** imagen del código QR (data URL o SVG) para escanear con la app de autenticación */
  qr: string
  /** la misma clave en texto, por si no se puede escanear */
  secret: string
}

/** Verificación en dos pasos con app de autenticación (TOTP) */
export interface MfaPort {
  /** true si la cuenta tiene la verificación activada y esta sesión aún no ha metido el código */
  pending(): Promise<boolean>
  factors(): Promise<MfaFactor[]>
  /** Empieza a dar de alta una app; descarta altas a medias anteriores */
  enroll(): Promise<MfaEnrollment>
  verify(factorId: string, code: string): Promise<void>
  unenroll(factorId: string): Promise<void>
}

export interface AuthPort {
  /** Botones de "Continuar con…" que se muestran en el login */
  readonly oauthProviders: readonly OAuthProvider[]
  currentUser(): Promise<User | null>
  /** Avisa de cada cambio de sesión. Devuelve la función para dejar de escuchar. */
  onChange(cb: (event: AuthEvent, user: User | null) => void): () => void
  signIn(email: string, password: string): Promise<void>
  signInWithOAuth(provider: OAuthProvider): Promise<void>
  /** Crea la cuenta; queda inactiva hasta confirmar el email */
  signUp(email: string, password: string): Promise<void>
  sendPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
  /** Cierra la sesión en todos los dispositivos */
  signOut(): Promise<void>
  /** Borra la cuenta y todos sus datos (exige 2FA si está activada) */
  deleteAccount(): Promise<void>
  mfa: MfaPort
}

/**
 * Acceso genérico a datos para cualquier módulo.
 * Cada módulo usa un prefijo de tabla propio (p. ej. "econ_"), así los módulos no se pisan.
 * El adaptador garantiza que cada usuario solo ve y cambia sus propias filas.
 */
export interface Repo<M extends Record<string, { id: string }>> {
  list<T extends keyof M & string>(t: T): Promise<M[T][]>
  insert<T extends keyof M & string>(t: T, rows: Omit<M[T], 'id'>[], upsertOn?: string): Promise<M[T][]>
  update<T extends keyof M & string>(t: T, id: string, patch: Partial<M[T]>): Promise<void>
  remove(t: keyof M & string, id: string): Promise<void>
  /** Documento único por usuario (ajustes del módulo) */
  getDoc<D extends object>(name: string, def: D): Promise<D>
  setDoc<D extends object>(name: string, doc: D): Promise<void>
}

export interface Backend {
  /** Nombre del proveedor, para mensajes y depuración */
  readonly name: string
  /** null = sin cuentas: un único usuario y datos solo en este navegador */
  readonly auth: AuthPort | null
  /** true si la base de datos ya borra en cascada (si no, la app lo emula al borrar) */
  readonly cascades: boolean
  repo<M extends Record<string, { id: string }>>(prefix: string): Repo<M>
  /**
   * Cómo llama un programa de fuera de la app (p. ej. un script de Google Sheets) a una función pública
   * de la base de datos que se protege con una clave personal (health_export). null si el proveedor no lo permite.
   */
  readonly externalCall: { url: (fn: string) => string; headers: Record<string, string> } | null
}
