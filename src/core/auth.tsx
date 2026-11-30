import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { backend, type User } from './backend'

export type { User }
const api = backend.auth
interface Auth {
  user: User | null
  ready: boolean
  /** true si el usuario llegó desde el enlace de "recuperar contraseña" */
  recovering: boolean
  /** true si tiene la verificación en dos pasos activada y aún no ha metido el código en esta sesión */
  needsMfa: boolean
  /** motivo del último cierre de sesión automático */
  notice: string | null
  refreshMfa: () => Promise<void>
  signOut: (reason?: string) => Promise<void>
}
const Ctx = createContext<Auth | null>(null)

const LOCAL_USER: User = __DEMO__
  ? { id: 'local', email: 'Usuario de prueba', name: 'Alex', hasPassword: false }
  : { id: 'local', email: 'Modo local', name: 'Modo local', hasPassword: false }
/** Cierre de sesión tras este tiempo sin usar la app */
export const IDLE_MINUTES = 30
const IDLE_KEY = 'econom:lastActivity'

const readActivity = () => {
  try {
    return Number(localStorage.getItem(IDLE_KEY)) || 0
  } catch {
    return 0
  }
}
const writeActivity = () => {
  try {
    localStorage.setItem(IDLE_KEY, String(Date.now()))
  } catch {
    /* sin almacenamiento: el temporizador en memoria sigue funcionando */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(api ? null : LOCAL_USER)
  const [ready, setReady] = useState(!api)
  const [recovering, setRecovering] = useState(false)
  const [needsMfa, setNeedsMfa] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  // mientras se comprueba si hace falta el código de dos pasos, no se muestra la app
  const [mfaChecked, setMfaChecked] = useState(true)
  const last = useRef(0)
  const userId = useRef<string | null>(null)

  const refreshMfa = useCallback(async () => {
    if (!api) return
    setNeedsMfa(await api.mfa.pending())
  }, [])

  const signOut = useCallback(async (reason?: string) => {
    await api?.signOut()
    setNotice(reason ?? null)
  }, [])

  useEffect(() => {
    if (!api) return
    api.currentUser().then(async (u) => {
      // si la app lleva cerrada más tiempo que el límite de inactividad, la sesión guardada no vale
      const prev = readActivity()
      if (u && prev && Date.now() - prev > IDLE_MINUTES * 60_000) {
        await signOut('Se cerró la sesión por inactividad.')
        setReady(true)
        return
      }
      setUser(u)
      userId.current = u?.id ?? null
      if (u) {
        writeActivity()
        await refreshMfa()
      }
      setReady(true)
    })
    return api.onChange((event, u) => {
      if (event === 'password_recovery') setRecovering(true)
      if (event === 'user_updated') setRecovering(false)
      if (event === 'signed_in') {
        writeActivity()
        setNotice(null)
      }
      const changed = (u?.id ?? null) !== userId.current
      userId.current = u?.id ?? null
      setUser(u)
      if (!u) setNeedsMfa(false)
      else if (changed) {
        setMfaChecked(false)
        // no llamar al proveedor dentro de este aviso (Supabase puede bloquearse): se hace en el siguiente ciclo
        setTimeout(() => refreshMfa().finally(() => setMfaChecked(true)), 0)
      }
    })
  }, [refreshMfa, signOut])

  // Temporizador de inactividad
  useEffect(() => {
    if (!api || !user) return
    last.current = Date.now()
    const bump = () => {
      const now = Date.now()
      if (now - last.current > 15_000) {
        last.current = now
        writeActivity()
      }
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const timer = setInterval(() => {
      const lastSeen = Math.max(last.current, readActivity())
      if (Date.now() - lastSeen > IDLE_MINUTES * 60_000) signOut('Se cerró la sesión por inactividad.')
    }, 30_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump))
      clearInterval(timer)
    }
  }, [user, signOut])

  return <Ctx.Provider value={{ user, ready: ready && mfaChecked, recovering, needsMfa, notice, refreshMfa, signOut }}>{children}</Ctx.Provider>
}

export function useAuth() {
  const a = useContext(Ctx)
  if (!a) throw new Error('AuthProvider missing')
  return a
}
