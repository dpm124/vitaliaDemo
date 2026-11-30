import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { db, DEFAULT_SETTINGS } from './db'
import type { BodyWeight, Daily, Exercise, Session, Settings, WorkSet } from './types'

export interface Data {
  settings: Settings
  exercises: Exercise[]
  sessions: Session[]
  sets: WorkSet[]
  weights: BodyWeight[]
  daily: Daily[]
}

const EMPTY: Data = { settings: DEFAULT_SETTINGS, exercises: [], sessions: [], sets: [], weights: [], daily: [] }

export async function loadAll(): Promise<Data> {
  const [settings, exercises, sessions, sets, weights, daily] = await Promise.all([
    db.getSettings(),
    db.list('exercises'),
    db.list('sessions'),
    db.list('sets'),
    db.list('weights'),
    db.list('daily'),
  ])
  // un entreno creado sin nota (sessionFor) no trae el campo en el modo local
  return { settings, exercises, sessions: sessions.map((s) => ({ ...s, note: s.note ?? '' })), sets, weights, daily }
}

interface Store {
  data: Data
  error: string | null
  clearError: () => void
  reload: () => Promise<void>
  /** Ejecuta una operación y recarga los datos */
  run: (fn: () => Promise<unknown>) => Promise<boolean>
  /** El entreno de ese día (lo crea si aún no existe). Dos toques seguidos no crean dos entrenos. */
  ensureSession: (date: string) => Promise<string>
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const inflight = useRef<Promise<void> | null>(null)
  const reload = useCallback(() => {
    if (inflight.current) return inflight.current
    inflight.current = (async () => {
      try {
        setData(await loadAll())
        setError(null)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setLoading(false)
        inflight.current = null
      }
    })()
    return inflight.current
  }, [])

  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      let ok = true
      try {
        await fn()
      } catch (e) {
        ok = false
        setError((e as Error).message)
      }
      await reload()
      return ok
    },
    [reload],
  )

  useEffect(() => {
    reload()
  }, [reload])

  if (loading) return <div className="flex min-h-screen items-center justify-center muted">Cargando…</div>
  return <Ctx.Provider value={{ data, error, clearError: () => setError(null), reload, run, ensureSession: db.sessionFor }}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
