import { createClient, type SupabaseClient, type User as SbUser } from '@supabase/supabase-js'
import { BackendError, type AuthEvent, type AuthPort, type Backend, type BackendErrorCode, type OAuthProvider, type Repo, type User } from './types'

/**
 * Adaptador de Supabase: cuentas (Supabase Auth) y datos (PostgreSQL con Row Level Security).
 * Es el único archivo de la app que conoce Supabase. La seguridad por usuario la aplica la base de datos
 * (supabase/*.sql), no este código.
 */
export function supabaseBackend(url: string, key: string, oauthProviders: readonly OAuthProvider[]): Backend {
  const sb = createClient(url, key, { auth: { flowType: 'pkce' } })
  return {
    name: 'supabase',
    auth: supabaseAuth(sb, oauthProviders),
    cascades: true, // las claves foráneas de la base de datos borran en cascada
    repo: (prefix) => supabaseRepo(sb, prefix),
    // la clave pública (publishable/anon) va en la web igualmente; sin la clave personal no da acceso a ningún dato
    externalCall: { url: (fn) => `${url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, headers: { apikey: key } },
  }
}

type SbError = { message?: string; code?: string } | null | undefined

const ERROR_PATTERNS: [BackendErrorCode, RegExp][] = [
  ['invalid_credentials', /invalid_credentials|invalid login credentials/i],
  ['email_not_confirmed', /email_not_confirmed|email not confirmed/i],
  ['rate_limited', /rate_limit|rate limit|too many/i],
  ['invalid_code', /mfa_verification_failed|mfa_challenge_expired|invalid.*(totp|code)|code.*(invalid|expired)/i],
  ['weak_password', /weak_password|weak|pwned|leaked|password should/i],
  ['same_password', /same_password|same.*password/i],
  ['reauthentication_needed', /reauthenticat|recent/i],
  ['network', /network|fetch/i],
]

/** Traduce un error de Supabase a los códigos comunes de la app */
export function mapSupabaseError(e: SbError): BackendError {
  const text = `${e?.code ?? ''} ${e?.message ?? ''}`
  const hit = ERROR_PATTERNS.find(([, re]) => re.test(text))
  return new BackendError(hit ? hit[0] : 'unknown', e?.message)
}

/** Devuelve los datos de una respuesta de Supabase o lanza el error ya traducido */
function ok<R extends { data: unknown; error: SbError }>(r: R): NonNullable<R['data']> {
  if (r.error) throw mapSupabaseError(r.error)
  return r.data as NonNullable<R['data']>
}

function toUser(u: SbUser | null | undefined): User | null {
  if (!u) return null
  const providers = (u.app_metadata?.providers as string[] | undefined) ?? [u.app_metadata?.provider as string]
  return {
    id: u.id,
    email: u.email ?? '',
    name: (u.user_metadata?.full_name as string) || u.email?.split('@')[0] || '',
    hasPassword: providers.includes('email'),
  }
}

const EVENTS: Record<string, AuthEvent> = {
  SIGNED_IN: 'signed_in',
  SIGNED_OUT: 'signed_out',
  PASSWORD_RECOVERY: 'password_recovery',
  USER_UPDATED: 'user_updated',
}

function supabaseAuth(sb: SupabaseClient, oauthProviders: readonly OAuthProvider[]): AuthPort {
  const back = () => window.location.origin
  return {
    oauthProviders,
    async currentUser() {
      const { data } = await sb.auth.getSession()
      return toUser(data.session?.user)
    },
    onChange(cb) {
      const { data } = sb.auth.onAuthStateChange((event, session) => cb(EVENTS[event] ?? 'other', toUser(session?.user)))
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      ok(await sb.auth.signInWithPassword({ email, password }))
    },
    async signInWithOAuth(provider) {
      ok(await sb.auth.signInWithOAuth({ provider, options: { redirectTo: back() } }))
    },
    async signUp(email, password) {
      ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: back() } }))
    },
    async sendPasswordReset(email) {
      ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: back() }))
    },
    async updatePassword(password) {
      ok(await sb.auth.updateUser({ password }))
    },
    async signOut() {
      // scope "global": invalida en el servidor todas las sesiones abiertas de la cuenta
      const r = await sb.auth.signOut({ scope: 'global' }).catch((error: Error) => ({ error }))
      if (r.error) await sb.auth.signOut({ scope: 'local' })
    },
    async deleteAccount() {
      ok(await sb.rpc('delete_my_account'))
    },
    mfa: {
      async pending() {
        const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel()
        return !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
      },
      async factors() {
        const d = ok(await sb.auth.mfa.listFactors())
        return d.totp.filter((f) => f.status === 'verified').map((f) => ({ id: f.id, name: f.friendly_name || '' }))
      },
      async enroll() {
        // limpia altas a medias que no se llegaron a verificar
        const all = ok(await sb.auth.mfa.listFactors()).all
        for (const f of all) if (f.status === 'unverified') ok(await sb.auth.mfa.unenroll({ factorId: f.id }))
        const name = `Vitalia ${new Date().toLocaleDateString('es-ES')} ${Math.random().toString(36).slice(2, 6)}`
        const d = ok(await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: name }))
        return { id: d.id, qr: d.totp.qr_code, secret: d.totp.secret }
      },
      async verify(factorId, code) {
        ok(await sb.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, '') }))
      },
      async unenroll(factorId) {
        ok(await sb.auth.mfa.unenroll({ factorId }))
        await sb.auth.refreshSession()
      },
    },
  }
}

const NUMERIC = new Set(['amount', 'balance', 'savings_value', 'invest_value', 'weight', 'kg', 'step', 'grade', 'pass_mark'])
/** PostgreSQL devuelve los `numeric` como texto: los pasamos a número */
function numify<T>(row: T): T {
  const r: any = { ...row }
  for (const k of Object.keys(r)) if (NUMERIC.has(k) && r[k] !== null) r[k] = Number(r[k])
  return r
}

function supabaseRepo<M extends Record<string, { id: string }>>(sb: SupabaseClient, prefix: string): Repo<M> {
  return {
    async list(t) {
      const out: any[] = []
      for (let from = 0; ; from += 1000) {
        // orden fijo para que las páginas no se solapen ni se salten filas (y en el orden en que se crearon)
        const page = ok(await sb.from(prefix + t).select('*').order('created_at').order('id').range(from, from + 999)) as any[]
        out.push(...page.map(numify))
        if (page.length < 1000) return out
      }
    },
    async insert(t, rows, upsertOn) {
      if (!rows.length) return []
      const q = upsertOn
        ? sb.from(prefix + t).upsert(rows as any, { onConflict: upsertOn }).select()
        : sb.from(prefix + t).insert(rows as any).select()
      return (ok(await q) as any[]).map(numify)
    },
    async update(t, id, patch) {
      ok(await sb.from(prefix + t).update(patch as any).eq('id', id))
    },
    async remove(t, id) {
      ok(await sb.from(prefix + t).delete().eq('id', id))
    },
    async getDoc(name, def) {
      const r = ok(await sb.from(prefix + name).select('*').maybeSingle()) as any
      if (!r) return { ...def }
      const { user_id: _u, updated_at: _t, ...rest } = r
      void _u
      void _t
      return numify({ ...def, ...rest })
    },
    async setDoc(name, doc) {
      const { user_id: _u, ...rest } = doc as any
      void _u
      ok(await sb.from(prefix + name).upsert({ ...rest, updated_at: new Date().toISOString() }))
    },
  }
}
