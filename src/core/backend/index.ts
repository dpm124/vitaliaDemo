import { localBackend } from './local'
import { supabaseBackend } from './supabase'
import type { Backend, OAuthProvider } from './types'

export * from './types'

const env = import.meta.env
const url = env.VITE_SUPABASE_URL as string | undefined
const key = env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Botones de "Continuar con…". Por defecto Google; VITE_OAUTH_PROVIDERS vacío los quita. */
export function parseOAuthProviders(raw: string | undefined): OAuthProvider[] {
  const known: readonly OAuthProvider[] = ['google']
  return (raw ?? 'google')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is OAuthProvider => (known as readonly string[]).includes(s))
}

/**
 * El proveedor que usa la app. Es el único sitio donde se elige:
 * para cambiar de servicio, escribe un adaptador nuevo (ver docs/cambiar-de-proveedor.md) y selecciónalo aquí.
 * Sin configuración (o en la demo) se usa el adaptador local.
 */
export const backend: Backend =
  !__DEMO__ && url && key ? supabaseBackend(url, key, parseOAuthProviders(env.VITE_OAUTH_PROVIDERS as string | undefined)) : localBackend

/** true = sin cuentas, datos solo en este navegador */
export const isLocal = backend.auth === null
