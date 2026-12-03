import type { Return, Transaction } from './types'
import { owedOf } from './calc'

/**
 * Devoluciones a tiendas.
 * - Enlazada con un gasto: desde que la apuntas, ese importe deja de contar como gasto en el mes del gasto.
 * - Suelta (no encuentras el gasto): resta de los gastos del mes de su fecha, en su libreta.
 * - Al reembolsarte no se apunta ningún ingreso: el gasto ya no contaba, así que el mes no se infla.
 * Ejemplo: compras unas zapatillas de 60 € el 3 de diciembre y decides devolverlas. Las marcas "a devolver":
 * los gastos de diciembre bajan 60 € y en Devoluciones ves "te tienen que devolver 60 €". Cuando llega
 * el dinero, la marcas reembolsada y desaparece de lo pendiente. Si al final te las quedas, borras la devolución.
 */

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * Movimientos para hacer cuentas: cada gasto con su devolución (`ret`) y una fila más por cada devolución suelta
 * (gasto de 0 € con `ret`, que resta su importe). No se guarda nunca: solo para resúmenes y listas.
 */
export function ledger(txs: Transaction[], returns: Return[]): Transaction[] {
  if (!returns.length) return txs
  const byTx = new Map(returns.filter((r) => r.tx_id).map((r) => [r.tx_id!, r]))
  const ids = new Set(txs.map((t) => t.id))
  const linked = txs.map((t) => (t.kind === 'expense' && byTx.has(t.id) ? { ...t, ret: byTx.get(t.id) } : t))
  // las sueltas y las de un gasto que ya no existe restan por su cuenta
  const loose = returns
    .filter((r) => !r.tx_id || !ids.has(r.tx_id))
    .map<Transaction>((r) => ({
      id: `devolucion-${r.id}`,
      economy_id: r.economy_id,
      kind: 'expense',
      date: r.date,
      description: r.description,
      category_id: null,
      amount: 0,
      is_fixed: false,
      recurring_id: null,
      ret: { ...r, tx_id: null },
    }))
  return [...linked, ...loose]
}

/** Solo los movimientos reales (sin las filas de devoluciones sueltas) */
export const realTxs = (l: Transaction[]) => l.filter((t) => !t.ret || t.ret.tx_id)

/** Lo máximo que se puede devolver de un gasto (lo que es tuyo) */
export const maxReturn = (t: Transaction) => r2(Math.max((Number(t.amount) || 0) - owedOf(t), 0))

/** Orden: primero la que vence antes; las que no tienen fecha límite, al final y de la más reciente a la más antigua */
export const byDeadline = (a: Return, b: Return) =>
  (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || b.date.localeCompare(a.date)

/** Devoluciones sin reembolsar (las que vencen antes primero) y cuánto te tienen que devolver */
export function pendingReturns(returns: Return[]) {
  const list = returns.filter((r) => r.status !== 'refunded').sort(byDeadline)
  return { list, total: r2(list.reduce((s, r) => s + Number(r.amount), 0)) }
}

/** Si falta la tabla en Supabase, explica qué hacer en vez de mostrar el error técnico */
export function friendlyReturnsError(e: unknown) {
  const msg = (e as Error)?.message ?? String(e)
  return /econ_returns|returns|schema cache/i.test(msg)
    ? 'Falta preparar la base de datos para las devoluciones: ejecuta una vez el SQL de devoluciones en Supabase (SQL Editor).'
    : msg
}

/**
 * Cómo va la fecha límite de una devolución por tramitar.
 * days: días que quedan (negativo = vencida). tone: 'late' vencida, 'soon' 3 días o menos, 'ok' más tarde.
 */
export function deadlineInfo(r: Pick<Return, 'deadline' | 'status'>, today: string) {
  if (!r.deadline || r.status !== 'pending') return null
  const days = Math.round((Date.parse(r.deadline + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86_400_000)
  const tone = days < 0 ? 'late' : days <= 3 ? 'soon' : 'ok'
  const text = days < 0 ? `Venció hace ${-days} ${-days === 1 ? 'día' : 'días'}` : days === 0 ? 'Último día hoy' : days === 1 ? 'Queda 1 día' : `Quedan ${days} días`
  return { days, tone: tone as 'late' | 'soon' | 'ok', text }
}
