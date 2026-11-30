import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { db, DEFAULT_SETTINGS } from './db'
import type { Category, Economy, Entity, Position, Recurring, Settings, Snapshot, Transaction } from './types'
import { addMonths, thisMonth } from '../../core/format'

export interface Data {
  settings: Settings
  economies: Economy[]
  categories: Category[]
  recurring: Recurring[]
  transactions: Transaction[]
  entities: Entity[]
  positions: Position[]
  snapshots: Snapshot[]
}

const EMPTY: Data = {
  settings: DEFAULT_SETTINGS,
  economies: [],
  categories: [],
  recurring: [],
  transactions: [],
  entities: [],
  positions: [],
  snapshots: [],
}

export const DEFAULT_CATEGORIES: Omit<Category, 'id'>[] = [
  ...[
    ['Alimentación', '🛒', '#22c55e'],
    ['Necesario', '📌', '#64748b'],
    ['Hogar', '🏠', '#0ea5e9'],
    ['Transporte', '🚌', '#3b82f6'],
    ['Salud', '💊', '#ef4444'],
    ['Suscripción', '🔁', '#a855f7'],
    ['Ocio', '🎉', '#f97316'],
    ['Snacks / Antojos', '🍫', '#eab308'],
    ['Tech', '💻', '#06b6d4'],
    ['Otros', '🏷️', '#94a3b8'],
  ].map(([name, icon, color], i) => ({ name, icon, color, kind: 'expense' as const, sort: i, archived: false })),
  ...[
    ['Trabajo', '💼', '#16a34a'],
    ['Familia', '👪', '#0ea5e9'],
    ['Regalo', '🎁', '#ec4899'],
    ['Venta', '🏷️', '#f59e0b'],
    ['Inversión', '📈', '#8b5cf6'],
    ['Reembolso', '↩️', '#64748b'],
    ['Otros', '➕', '#94a3b8'],
  ].map(([name, icon, color], i) => ({ name, icon, color, kind: 'income' as const, sort: i, archived: false })),
]

export async function loadAll(): Promise<Data> {
  const [settings, economies, categories, recurring, transactions, entities, positions, snapshots] = await Promise.all([
    db.getSettings(),
    db.list('economies'),
    db.list('categories'),
    db.list('recurring'),
    db.list('transactions'),
    db.list('entities'),
    db.list('positions'),
    db.list('snapshots'),
  ])
  return { settings, economies, categories, recurring, transactions, entities, positions, snapshots }
}

/** Primera vez: crea las economías y categorías por defecto */
async function ensureDefaults(d: Data) {
  let changed = false
  if (!d.economies.length) {
    await db.insert('economies', [
      { name: 'Personal', color: '#6366f1', settlement: false, settlement_label: '', sort: 0 },
    ])
    changed = true
  }
  if (!d.categories.length) {
    await db.insert('categories', DEFAULT_CATEGORIES)
    changed = true
  }
  return changed
}

/** Genera los movimientos fijos de los meses que aún no se han generado */
async function runRecurring(d: Data) {
  const now = thisMonth()
  let changed = false
  for (const r of d.recurring) {
    if (!r.active) continue
    let m = r.last_month ? addMonths(r.last_month, 1) : r.start_month
    const rows: Omit<Transaction, 'id'>[] = []
    for (; m <= now && (!r.end_month || m <= r.end_month); m = addMonths(m, 1)) {
      rows.push({
        economy_id: r.economy_id,
        kind: r.kind,
        date: `${m}-${String(r.day).padStart(2, '0')}`,
        description: r.description,
        category_id: r.category_id,
        amount: r.amount,
        is_fixed: true,
        recurring_id: r.id,
      })
    }
    if (rows.length) {
      await db.insert('transactions', rows)
      await db.update('recurring', r.id, { last_month: rows[rows.length - 1].date.slice(0, 7) })
      changed = true
    }
  }
  return changed
}

interface Store {
  data: Data
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  /** Ejecuta una operación y recarga los datos */
  run: (fn: () => Promise<unknown>) => Promise<void>
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // una sola recarga a la vez: evita crear dos veces los valores por defecto o los fijos
  const inflight = useRef<Promise<void> | null>(null)
  const reload = useCallback(() => {
    if (inflight.current) return inflight.current
    inflight.current = (async () => {
      try {
        let d = await loadAll()
        if ((await ensureDefaults(d)) || (await runRecurring(d))) d = await loadAll()
        setData(d)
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
      try {
        await fn()
      } catch (e) {
        setError((e as Error).message)
      }
      await reload()
    },
    [reload],
  )

  useEffect(() => {
    reload()
  }, [reload])

  if (loading) return <div className="flex min-h-screen items-center justify-center muted">Cargando…</div>
  return <Ctx.Provider value={{ data, loading, error, reload, run }}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
