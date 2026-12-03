import { owedOf } from './calc'
import type { Bill, BillItem, Category, OwedShare, Transaction } from './types'

/**
 * Lo que te deben otras personas.
 * - Un gasto de la categoría Préstamo es todo de una persona; uno de Regalo se reparte entre varias.
 *   Cada parte (`owed_split`) se puede marcar como pagada a mano.
 * - Un pago (ingreso con `owed_amount` y `owed_by`, p. ej. un Bizum) lo asignas tú a gastos concretos
 *   (`paid_by` en cada parte). Nada se reparte solo: lo que no asignas queda "a su favor".
 * Lo que te debe cada persona = lo que falta de sus partes − su saldo a favor.
 */

const r2 = (n: number) => Math.round(n * 100) / 100
/** "Marta", " marta " y "MARTA" son la misma persona */
export const personKey = (s?: string) => (s ?? '').trim().toLowerCase()
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

/** Qué categorías de gasto permiten apuntar lo que te deben */
export type OwedKind = 'loan' | 'gift'
export function owedKind(c?: Pick<Category, 'name' | 'kind'> | null): OwedKind | null {
  if (!c || c.kind !== 'expense') return null
  const n = plain(c.name)
  if (n.startsWith('prestamo')) return 'loan'
  if (n.startsWith('regalo')) return 'gift'
  return null
}
export const OWED_CATEGORIES = [
  { name: 'Préstamo', icon: '🤝', color: '#f59e0b', kind: 'expense' as const },
  { name: 'Regalo', icon: '🎁', color: '#ec4899', kind: 'expense' as const },
]

/** Partes de un gasto (también lee gastos antiguos que solo tenían `owed_amount` y `owed_by`) */
export function sharesOf(t: Transaction): OwedShare[] {
  if (t.kind !== 'expense') return []
  if (Array.isArray(t.owed_split) && t.owed_split.length) return t.owed_split
  const o = owedOf(t)
  return o > 0 ? [{ person: t.owed_by ?? '', amount: o, paid_at: null }] : []
}

export interface OwedItem {
  tx: Transaction
  /** posición de la parte dentro de `owed_split` */
  index: number
  person: string
  /** lo que te debía de este gasto */
  owed: number
  /** lo que ya te han pagado de él con pagos asignados */
  covered: number
  /** lo que aún falta (0 = pagado) */
  left: number
  /** cómo se pagó: marcado a mano, con pagos asignados, a medias o aún nada */
  paid: 'manual' | 'bizum' | 'partial' | null
}

/** Pago de una persona y cuánto queda sin asignar a ningún gasto */
export interface Payment {
  tx: Transaction
  free: number
}

export interface PersonAccount {
  key: string
  /** nombre tal como lo escribiste la última vez ('' = sin nombre) */
  person: string
  /** lo que falta de sus partes (sin marcar y sin cubrir con pagos asignados) */
  owed: number
  /** todo lo que te ha pagado (Bizum, efectivo…) */
  paid: number
  /** pagos sin asignar a ningún gasto: saldo a su favor */
  credit: number
  /** positivo: te debe; negativo: te ha pagado de más */
  balance: number
  /** de más antigua a más reciente */
  items: OwedItem[]
  payments: Transaction[]
  /** pagos con dinero sin asignar, del más antiguo al más reciente */
  unassigned: Payment[]
}

export function accounts(txs: Transaction[]): PersonAccount[] {
  const map = new Map<string, PersonAccount>()
  const get = (name: string) => {
    const key = personKey(name)
    if (!map.has(key)) map.set(key, { key, person: '', owed: 0, paid: 0, credit: 0, balance: 0, items: [], payments: [], unassigned: [] })
    const a = map.get(key)!
    if (name.trim()) a.person = name.trim()
    return a
  }
  const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date))
  // pagos que existen (si borras un pago, lo que tenía asignado vuelve a estar pendiente)
  const pays = new Map(sorted.filter((t) => t.kind === 'income' && owedOf(t) > 0).map((t) => [t.id, t]))
  const used = new Map<string, number>()
  for (const t of sorted) {
    if (t.kind === 'income') {
      if (!pays.has(t.id)) continue
      const a = get(t.owed_by ?? '')
      a.paid = r2(a.paid + owedOf(t))
      a.payments.push(t)
      continue
    }
    sharesOf(t).forEach((s, index) => {
      const amount = Number(s.amount) || 0
      if (amount <= 0) return
      const a = get(s.person ?? '')
      let covered = 0
      for (const p of s.paid_by ?? []) {
        if (!pays.has(p.tx)) continue
        const v = Math.max(Number(p.amount) || 0, 0)
        covered = r2(covered + v)
        used.set(p.tx, r2((used.get(p.tx) ?? 0) + v))
      }
      covered = Math.min(covered, amount)
      const manual = !!s.paid_at
      const left = manual ? 0 : r2(amount - covered)
      a.owed = r2(a.owed + left)
      a.items.push({ tx: t, index, person: s.person ?? '', owed: amount, covered, left, paid: manual ? 'manual' : left === 0 ? 'bizum' : covered > 0 ? 'partial' : null })
    })
  }
  for (const a of map.values()) {
    for (const p of a.payments) {
      const free = r2(owedOf(p) - (used.get(p.id) ?? 0))
      if (free > 0.004) a.unassigned.push({ tx: p, free })
    }
    a.credit = r2(a.unassigned.reduce((s, p) => s + p.free, 0))
    a.balance = r2(a.owed - a.credit)
  }
  return [...map.values()].sort((a, b) => Number(!a.person) - Number(!b.person) || b.balance - a.balance)
}

/**
 * Reparte un pago entre los gastos que eliges, en el orden en que los pasas.
 * - `sources`: de dónde sale el dinero (el pago nuevo y, si quieres, el saldo a favor), en orden.
 * - `items`: los gastos elegidos; el último puede quedar a medias si no llega.
 * Devuelve el nuevo `owed_split` de cada gasto tocado y lo que sobra sin asignar.
 */
export function assignPayment(items: OwedItem[], sources: { tx: string; amount: number }[]) {
  const pool = sources.filter((s) => s.amount > 0).map((s) => ({ ...s }))
  const splits = new Map<string, OwedShare[]>()
  for (const it of items) {
    let need = it.left
    const split = splits.get(it.tx.id) ?? sharesOf(it.tx).map((s) => ({ ...s, paid_by: [...(s.paid_by ?? [])] }))
    for (const src of pool) {
      if (need <= 0.004) break
      const v = r2(Math.min(need, src.amount))
      if (v <= 0) continue
      const share = split[it.index]
      const same = share.paid_by!.find((p) => p.tx === src.tx)
      if (same) same.amount = r2(same.amount + v)
      else share.paid_by!.push({ tx: src.tx, amount: v })
      src.amount = r2(src.amount - v)
      need = r2(need - v)
    }
    splits.set(it.tx.id, split)
  }
  return { splits, left: r2(pool.reduce((s, p) => s + p.amount, 0)) }
}

/** Quita lo que estaba asignado de un pago (p. ej. al deshacerlo) */
export function withoutPayment(t: Transaction, paymentId: string): OwedShare[] {
  return sharesOf(t).map((s) => ({ ...s, paid_by: (s.paid_by ?? []).filter((p) => p.tx !== paymentId) }))
}

/** Lo que falta por pagarte de cada gasto (id → importe) */
export function leftByTx(txs: Transaction[]) {
  const m = new Map<string, number>()
  for (const a of accounts(txs)) for (const it of a.items) m.set(it.tx.id, r2((m.get(it.tx.id) ?? 0) + it.left))
  return m
}

/** Estado de cada parte de un gasto (para enseñarlo en la lista de movimientos) */
export function itemsByTx(txs: Transaction[]) {
  const m = new Map<string, OwedItem[]>()
  for (const a of accounts(txs)) for (const it of a.items) m.set(it.tx.id, [...(m.get(it.tx.id) ?? []), it].sort((x, y) => x.index - y.index))
  return m
}

/** Partes pendientes, de la más reciente a la más antigua */
export function pendingItems(txs: Transaction[]) {
  return accounts(txs)
    .flatMap((a) => a.items.filter((i) => i.left > 0))
    .sort((a, b) => b.tx.date.localeCompare(a.tx.date))
}

/** Nuevo reparto de un gasto con una parte marcada como pagada (fecha) o pendiente (null) */
export function withPaid(t: Transaction, index: number, paid_at: string | null): OwedShare[] {
  return sharesOf(t).map((s, i) => (i === index ? { ...s, paid_at } : s))
}

/**
 * Todo lo que te deben: lo que te debe cada persona más las líneas de listas de cobro sin pagar
 * que no vienen de un gasto marcado (esas ya están en la cuenta de su persona).
 */
export function owedTotal(txs: Transaction[], bills: Bill[], items: BillItem[]) {
  const open = new Set(bills.filter((b) => !b.paid_at).map((b) => b.id))
  const loose = items.filter((i) => open.has(i.bill_id) && !i.tx_id).reduce((s, i) => s + Number(i.amount), 0)
  return r2(accounts(txs).reduce((s, a) => s + Math.max(a.balance, 0), 0) + loose)
}

/** Nombres ya usados (para sugerirlos al escribir) */
export function knownPeople(txs: Transaction[], bills: Bill[] = []) {
  const m = new Map<string, string>()
  const names = [...txs.flatMap((t) => [t.owed_by, ...sharesOf(t).map((s) => s.person)]), ...bills.map((b) => b.person)]
  for (const n of names) if (n?.trim()) m.set(personKey(n), n.trim())
  return [...m.values()].sort((a, b) => a.localeCompare(b, 'es'))
}

/** "Ana y Luis te deben", "Marta te debe" */
export const owesVerb = (who: string) => (/\sy\s|,/i.test(who) ? 'deben' : 'debe')

/** Si falta una columna nueva en Supabase, explica qué hacer en vez de mostrar el error técnico */
export function friendlyDbError(e: unknown) {
  const msg = (e as Error)?.message ?? String(e)
  return /owed_|tx_id|schema cache/i.test(msg)
    ? 'Falta preparar la base de datos para esto: ejecuta una vez el SQL de "lo que me deben" en Supabase (SQL Editor).'
    : msg
}
