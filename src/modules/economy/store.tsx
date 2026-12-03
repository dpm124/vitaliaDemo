import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { db, DEFAULT_SETTINGS } from './db'
import type { Bill, BillItem, Category, Economy, Entity, Position, Recurring, Return, Settings, Snapshot, Transaction, WealthMove } from './types'
import { addMonths, thisMonth } from '../../core/format'
import { OWED_CATEGORIES, owedKind } from './owed'
import { ledger } from './returns'

export interface Data {
  settings: Settings
  economies: Economy[]
  categories: Category[]
  recurring: Recurring[]
  transactions: Transaction[]
  entities: Entity[]
  positions: Position[]
  snapshots: Snapshot[]
  /** traspasos y rendimientos de Patrimonio */
  wealth_moves: WealthMove[]
  /** true si aún no existe la tabla de traspasos (falta ejecutar el SQL en Supabase) */
  movesMissing?: boolean
  bills: Bill[]
  bill_items: BillItem[]
  /** true si aún no existen las tablas de listas de cobro (falta ejecutar el SQL en Supabase) */
  billsMissing?: boolean
  returns: Return[]
  /** true si aún no existe la tabla de devoluciones (falta ejecutar el SQL en Supabase) */
  returnsMissing?: boolean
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
  wealth_moves: [],
  bills: [],
  bill_items: [],
  returns: [],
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
  // las listas de cobro son nuevas: si sus tablas aún no existen, el resto de Economía sigue funcionando
  let bills: Bill[] = []
  let bill_items: BillItem[] = []
  let billsMissing = false
  try {
    ;[bills, bill_items] = await Promise.all([db.list('bills'), db.list('bill_items')])
  } catch {
    billsMissing = true
  }
  // igual con las devoluciones
  let returns: Return[] = []
  let returnsMissing = false
  try {
    returns = await db.list('returns')
  } catch {
    returnsMissing = true
  }
  // y con los traspasos de Patrimonio
  let wealth_moves: WealthMove[] = []
  let movesMissing = false
  try {
    wealth_moves = await db.list('wealth_moves')
  } catch {
    movesMissing = true
  }
  return {
    settings, economies, categories, recurring, transactions, entities, positions, snapshots, wealth_moves, bills, bill_items, returns,
    ...(billsMissing ? { billsMissing } : {}),
    ...(movesMissing ? { movesMissing } : {}),
    ...(returnsMissing ? { returnsMissing } : {}),
  }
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
  // categorías de gasto que permiten apuntar lo que te deben (si las archivas, no se vuelven a crear)
  const missing = OWED_CATEGORIES.filter((o) => !(changed ? DEFAULT_CATEGORIES : d.categories).some((c) => owedKind(c) === owedKind(o)))
  if (missing.length) {
    const n = changed ? DEFAULT_CATEGORIES.length : d.categories.length
    await db.insert('categories', missing.map((m, i) => ({ ...m, sort: n + i, archived: false })))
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
  /**
   * Movimientos para hacer cuentas (resúmenes, balance, liquidación): los gastos llevan su devolución
   * y hay una fila más por cada devolución suelta. Ver returns.ts.
   */
  ledger: Transaction[]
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

  const led = useMemo(() => ledger(data.transactions, data.returns), [data.transactions, data.returns])

  if (loading) return <div className="flex min-h-screen items-center justify-center muted">Cargando…</div>
  return <Ctx.Provider value={{ data, ledger: led, loading, error, reload, run }}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
