import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { db, DEFAULT_SETTINGS } from './db'
import type { ClassSlot, GradePart, PlanItem, Settings, Subject, Task } from './types'

export interface Data {
  settings: Settings
  subjects: Subject[]
  classes: ClassSlot[]
  tasks: Task[]
  grade_parts: GradePart[]
  plan: PlanItem[]
}

const EMPTY: Data = { settings: DEFAULT_SETTINGS, subjects: [], classes: [], tasks: [], grade_parts: [], plan: [] }

export async function loadAll(): Promise<Data> {
  const [settings, subjects, classes, tasks, grade_parts, plan] = await Promise.all([
    db.getSettings(),
    db.list('subjects'),
    db.list('classes'),
    db.list('tasks'),
    db.list('grade_parts'),
    db.list('plan'),
  ])
  return { settings, subjects, classes, tasks, grade_parts, plan }
}

interface Store {
  data: Data
  error: string | null
  clearError: () => void
  reload: () => Promise<void>
  /** Ejecuta una operación y recarga los datos */
  run: (fn: () => Promise<unknown>) => Promise<boolean>
  /** Cambia una fila al momento (sin esperar a la base de datos) y la guarda; si falla, recarga */
  patch: <T extends 'tasks' | 'plan'>(t: T, id: string, p: Partial<Data[T][number]>) => void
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

  const patch = useCallback<Store['patch']>(
    (t, id, p) => {
      setData((d) => ({ ...d, [t]: (d[t] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...p } : r)) }))
      db.update(t, id, p as never).catch((e) => {
        setError((e as Error).message)
        reload()
      })
    },
    [reload],
  )

  useEffect(() => {
    reload()
  }, [reload])

  if (loading) return <div className="flex min-h-screen items-center justify-center muted">Cargando…</div>
  return <Ctx.Provider value={{ data, error, clearError: () => setError(null), reload, run, patch }}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
