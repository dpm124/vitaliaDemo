import { db as econ } from '../economy/db'
import type { Category, Economy, Kind } from '../economy/types'

/**
 * Paso de Eventos a Economía: crea (o actualiza) un movimiento en una libreta de Economía.
 * Eventos guarda el id del movimiento, así nunca se pasa dos veces lo mismo.
 */

/** Libretas a las que se puede pasar (las que no son "financiadas por otra persona"), con Personal primero */
export async function economies(): Promise<Economy[]> {
  const list = await econ.list('economies')
  const own = list.filter((e) => !e.settlement)
  const pick = own.length ? own : list
  return [...pick].sort((a, b) => (b.name.toLowerCase() === 'personal' ? 1 : 0) - (a.name.toLowerCase() === 'personal' ? 1 : 0) || a.sort - b.sort)
}

/** La categoría "Eventos" del tipo pedido; si no existe, la crea */
async function eventsCategory(kind: Kind): Promise<string> {
  const cats = await econ.list('categories')
  const found = cats.find((c: Category) => c.kind === kind && !c.archived && c.name.trim().toLowerCase() === 'eventos')
  if (found) return found.id
  const [c] = await econ.insert('categories', [{ name: 'Eventos', kind, color: '#9f1239', icon: kind === 'income' ? '💍' : '🎻', sort: 99, archived: false }])
  return c.id
}

export interface Send {
  economyId: string
  kind: Kind
  date: string
  description: string
  amount: number
  /** movimiento ya creado antes (se actualiza en vez de crear otro) */
  txId: string | null
}

/** Crea o actualiza el movimiento y devuelve su id */
export async function sendToEconomy(s: Send): Promise<string> {
  const category_id = await eventsCategory(s.kind)
  const row = { economy_id: s.economyId, kind: s.kind, date: s.date, description: s.description.slice(0, 200), category_id, amount: Math.round(s.amount * 100) / 100 }
  if (s.txId) {
    // si lo borraste en Economía, se crea de nuevo
    const exists = (await econ.list('transactions')).some((t) => t.id === s.txId)
    if (exists) {
      await econ.update('transactions', s.txId, row)
      return s.txId
    }
  }
  const [t] = await econ.insert('transactions', [{ ...row, is_fixed: false, recurring_id: null }])
  return t.id
}
