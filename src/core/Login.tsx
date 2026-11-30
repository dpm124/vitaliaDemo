import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { backend } from './backend'
import { checkPassword, PASSWORD_HINT } from './password'
import { authError } from './errors'
import { BrandLogo, BrandTitle } from './Home'
import { useAuth } from './auth'

type Mode = 'signin' | 'signup' | 'forgot'

export function Login() {
  const { notice } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  // el login solo se muestra cuando hay un proveedor con cuentas
  const api = backend.auth!

  async function google() {
    try {
      await api.signInWithOAuth('google')
    } catch (err) {
      setMsg({ ok: false, text: authError(err) })
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      if (mode === 'signin') {
        await api.signIn(email, password)
      } else if (mode === 'signup') {
        const weak = checkPassword(password, email)
        if (weak) return setMsg({ ok: false, text: weak })
        await api.signUp(email, password)
        // mismo mensaje exista o no la cuenta, para no revelar qué emails están registrados
        setMsg({ ok: true, text: 'Si el email es válido, te llegará un correo para confirmar la cuenta. Hasta entonces no podrás entrar.' })
      } else {
        await api.sendPasswordReset(email)
        setMsg({ ok: true, text: 'Si el correo existe, te llegará un enlace para cambiar la contraseña.' })
      }
    } catch (err) {
      setMsg({ ok: false, text: authError(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <BrandLogo className="mx-auto h-24 w-24" />
          <BrandTitle className="mt-1 text-4xl" />
          <p className="mt-1 muted">Universidad, economía y salud en un solo sitio.</p>
        </div>
        <div className="card space-y-4 p-5">
          {notice && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">{notice}</p>}
          {mode !== 'forgot' && api.oauthProviders.includes('google') && (
            <>
              <button className="btn-ghost w-full" onClick={google}>
                <GoogleIcon /> Continuar con Google
              </button>
              <div className="flex items-center gap-3 text-xs muted">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" /> o con email <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>
            </>
          )}
          <form className="space-y-3" onSubmit={submit}>
            <input className="input" type="email" required placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            {mode !== 'forgot' && (
              <input
                className="input"
                type="password"
                required
                placeholder="Contraseña"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
            <button className="btn-primary w-full" disabled={busy}>
              {mode === 'signin' ? 'Entrar' : mode === 'signup' ? 'Crear cuenta' : 'Enviar enlace'}
            </button>
          </form>
          {mode === 'signup' && <p className="text-xs muted">{PASSWORD_HINT} Evita contraseñas comunes o que contengan tu email.</p>}
          {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{msg.text}</p>}
          <div className="flex justify-between text-sm">
            {mode === 'signin' ? (
              <>
                <button className="text-indigo-600 dark:text-indigo-400" onClick={() => setMode('signup')}>Crear cuenta</button>
                <button className="muted" onClick={() => setMode('forgot')}>¿Olvidaste la contraseña?</button>
              </>
            ) : (
              <button className="text-indigo-600 dark:text-indigo-400" onClick={() => setMode('signin')}>Ya tengo cuenta</button>
            )}
          </div>
        </div>
        <p className="mt-4 text-center text-xs muted">
          <Link to="/privacidad" className="underline">Política de privacidad</Link>
        </p>
      </div>
    </div>
  )
}

export function NewPassword() {
  const { user, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const weak = checkPassword(password, user?.email)
    if (weak) return setErr(weak)
    try {
      await backend.auth!.updatePassword(password)
    } catch (e2) {
      return setErr(authError(e2))
    }
    // tras cambiar la contraseña se cierran todas las sesiones abiertas
    await signOut('Contraseña cambiada. Entra con la nueva.')
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form className="card w-full max-w-sm space-y-3 p-5" onSubmit={submit}>
        <h1 className="text-xl font-semibold">Nueva contraseña</h1>
        <p className="text-xs muted">{PASSWORD_HINT}</p>
        <input className="input" type="password" autoComplete="new-password" maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Nueva contraseña" />
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <button className="btn-primary w-full">Guardar</button>
      </form>
    </div>
  )
}

/** Segundo paso del login: código de la app de autenticación */
export function MfaChallenge() {
  const { refreshMfa, signOut } = useAuth()
  const [factorId, setFactorId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    backend.auth!.mfa.factors().then((f) => setFactorId(f[0]?.id ?? null), () => setErr(authError(null)))
  }, [])
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!factorId) return
    setBusy(true)
    try {
      await backend.auth!.mfa.verify(factorId, code)
    } catch (e2) {
      return setErr(authError(e2))
    } finally {
      setBusy(false)
    }
    await refreshMfa()
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form className="card w-full max-w-sm space-y-3 p-5" onSubmit={submit}>
        <h1 className="text-xl font-semibold">Verificación en dos pasos</h1>
        <p className="text-sm muted">Escribe el código de 6 dígitos de tu app de autenticación.</p>
        <input
          className="input text-center text-2xl tracking-[0.4em] tabular-nums"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          aria-label="Código de verificación"
        />
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <button className="btn-primary w-full" disabled={busy || code.length !== 6 || !factorId}>Verificar</button>
        <button type="button" className="w-full text-sm muted" onClick={() => signOut()}>Salir</button>
      </form>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
