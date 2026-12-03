import { addMonths, money, monthRange } from '../../core/format'
import { autoColor } from './colors'
import { POSITION_TYPES, type Entity, type Position, type Snapshot, type WealthMove } from './types'

/**
 * Patrimonio con trazabilidad.
 *
 * En una inversión el saldo cambia por dos motivos: dinero tuyo que metes o sacas (traspasos)
 * y rendimiento (revalorización, dividendos, intereses, comisiones). Separándolos:
 *   aportado  = lo que tenías al empezar + traspasos que entran − traspasos que salen
 *   beneficio = valor − aportado + rendimientos que se cobraron en otra cuenta
 *   revalorización = beneficio − rendimientos apuntados
 * "Lo que tenías al empezar" es la fila `opening` o, si no hay, el primer saldo apuntado
 * (así lo que ya había antes de esta versión empieza con beneficio 0 y no se pierde nada).
 */
export interface Perf {
  /** valor (saldo) a esa fecha */
  value: number
  /** dinero tuyo metido (neto) */
  contributed: number
  /** beneficio real: revalorización + rendimientos */
  gain: number
  /** rendimiento sobre lo aportado (0,024 = 2,4 %); null si no hay nada aportado */
  pct: number | null
  /** dividendos, intereses y comisiones apuntados */
  yields: number
  /** lo que ha subido o bajado el precio (beneficio − rendimientos) */
  revaluation: number
  /** fecha hasta la que cuenta "lo que tenías al empezar" */
  baseDate: string | null
  /** true si "lo que tenías al empezar" lo ha escrito la persona (si no, es el primer saldo) */
  hasOpening: boolean
}

const r2 = (n: number) => Math.round(n * 100) / 100

/** Saldo de una cuenta a una fecha (última foto hasta ese día, incluido) */
export function valueAt(snaps: Snapshot[], positionId: string, date: string) {
  let best: Snapshot | undefined
  for (const s of snaps) if (s.position_id === positionId && s.date <= date && (!best || s.date > best.date)) best = s
  return best?.balance
}

/** Primera foto de una cuenta */
export function firstSnapshot(snaps: Snapshot[], positionId: string) {
  let first: Snapshot | undefined
  for (const s of snaps) if (s.position_id === positionId && (!first || s.date < first.date)) first = s
  return first
}

/**
 * Rendimiento de una cuenta hasta `until` (incluido; sin fecha = hasta hoy con el saldo actual).
 * `value` permite probar un valor nuevo antes de guardarlo.
 */
export function positionPerf(p: Position, snaps: Snapshot[], moves: WealthMove[], until?: string, value?: number): Perf {
  const opening = moves.find((m) => m.kind === 'opening' && m.to_position_id === p.id)
  const first = firstSnapshot(snaps, p.id)
  const baseDate = opening?.date ?? first?.date ?? null
  let contributed = opening ? Number(opening.amount) : (first?.balance ?? 0)
  let yields = 0
  let paidOut = 0
  for (const m of moves) {
    if (m.kind === 'opening') continue
    if (baseDate && m.date <= baseDate) continue // ya está dentro de lo que tenías al empezar
    if (until && m.date > until) continue
    const amt = Number(m.amount)
    if (m.kind === 'transfer') {
      if (m.to_position_id === p.id) contributed += amt
      if (m.from_position_id === p.id) contributed -= amt
    } else if (m.from_position_id === p.id) {
      yields += amt
      // cobrado en otra cuenta: ya no está en el valor de esta, pero es beneficio suyo
      if (m.to_position_id && m.to_position_id !== p.id) paidOut += amt
    }
  }
  const v = value ?? (until ? (valueAt(snaps, p.id, until) ?? 0) : p.balance)
  const gain = v - contributed + paidOut
  return {
    value: r2(v),
    contributed: r2(contributed),
    gain: r2(gain),
    pct: contributed > 0 ? gain / contributed : null,
    yields: r2(yields),
    revaluation: r2(gain - yields),
    baseDate,
    hasOpening: !!opening,
  }
}

/** Para las cuentas seguras solo cuentan los rendimientos (intereses): el resto son gastos e ingresos del día a día */
export function safeYields(p: Position, moves: WealthMove[], until?: string) {
  return r2(moves.filter((m) => m.kind === 'yield' && m.from_position_id === p.id && (!until || m.date <= until)).reduce((a, m) => a + Number(m.amount), 0))
}

export const isInvestment = (p: Position) => !POSITION_TYPES[p.type].safe

/** Resumen de todo el patrimonio: aportado y valor de las inversiones y beneficio total */
export function wealthPerf(positions: Position[], snaps: Snapshot[], moves: WealthMove[]) {
  let contributed = 0
  let value = 0
  let gain = 0
  let yields = 0
  let interest = 0
  for (const p of positions) {
    if (isInvestment(p)) {
      const x = positionPerf(p, snaps, moves)
      contributed += x.contributed
      value += x.value
      gain += x.gain
      yields += x.yields
    } else interest += safeYields(p, moves)
  }
  const total = gain + interest
  return {
    contributed: r2(contributed),
    value: r2(value),
    /** beneficio de las inversiones */
    gain: r2(gain),
    pct: contributed > 0 ? gain / contributed : null,
    yields: r2(yields),
    /** intereses de cuentas de ahorro y corrientes */
    interest: r2(interest),
    /** beneficio real total (inversiones + intereses) */
    total: r2(total),
  }
}

/** Evolución mes a mes de lo aportado frente al valor de las inversiones */
export function investHistory(positions: Position[], snaps: Snapshot[], moves: WealthMove[], until: string) {
  const inv = positions.filter(isInvestment)
  const ids = new Set(inv.map((p) => p.id))
  const mine = snaps.filter((s) => ids.has(s.position_id))
  if (!mine.length) return []
  const first = mine.reduce((m, s) => (s.date < m ? s.date : m), mine[0].date).slice(0, 7)
  return monthRange(first, until).map((m) => {
    const end = lastDay(m)
    let contributed = 0
    let value = 0
    for (const p of inv) {
      const f = firstSnapshot(snaps, p.id)
      if (!f || f.date > end) continue
      const x = positionPerf(p, snaps, moves, end)
      contributed += x.contributed
      value += x.value
    }
    return { month: m, contributed: r2(contributed), value: r2(value), gain: r2(value - contributed) }
  })
}

/** Total de una entidad mes a mes (para su minigráfica): últimos `months` meses */
export function entitySeries(positions: Position[], snaps: Snapshot[], entityId: string, until: string, months = 12) {
  const mine = positions.filter((p) => p.entity_id === entityId)
  if (!mine.length) return []
  const from = addMonths(until, -(months - 1))
  return monthRange(from, until)
    .map((m) => {
      const end = lastDay(m)
      let total = 0
      let any = false
      for (const p of mine) {
        const v = valueAt(snaps, p.id, end)
        if (v !== undefined) {
          total += v
          any = true
        }
      }
      return any ? { month: m, total: r2(total) } : null
    })
    .filter((x): x is { month: string; total: number } => !!x)
}

/** Fin de mes para comparar como texto: "2026-12-00" va después de cualquier día de noviembre y antes del 1 de diciembre */
const lastDay = (ym: string) => addMonths(ym, 1) + '-00'

/** Color de una entidad: el suyo o uno estable a partir del nombre */
export function entityColor(e: Pick<Entity, 'name' | 'color'>) {
  if (e.color) return e.color
  let h = 0
  for (const ch of e.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return autoColor(h)
}

/** Lo que pasa con los saldos al mover dinero: nuevos saldos de origen y destino (si se pueden poner a esa fecha) */
export function transferEffect(from: Position | undefined, to: Position | undefined, amount: number, date: string) {
  return {
    from: from && date >= from.updated_at ? r2(from.balance - amount) : undefined,
    to: to && date >= to.updated_at ? r2(to.balance + amount) : undefined,
  }
}

/** "+2,4 %" */
export const pct = (x: number | null) => (x === null ? '' : `${x >= 0 ? '+' : ''}${(x * 100).toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`)
/** "+60,00 €" */
export const signed = (n: number) => `${n > 0 ? '+' : ''}${money(n)}`
