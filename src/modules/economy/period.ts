import { addMonths, monthName, monthRange } from '../../core/format'
import { goal, ownAmount, summarize } from './calc'
import type { Category, Settings, Transaction } from './types'

/**
 * Periodos del balance. Los fijos van alineados con el calendario
 * (p. ej. trimestre = ene–mar, abr–jun…) y el curso va de septiembre a agosto.
 * "custom" es un rango libre de meses que elige el usuario.
 */
export type PeriodKind = 'quarter' | 'four' | 'half' | 'year' | 'course' | 'custom'

export const PERIODS: { kind: Exclude<PeriodKind, 'custom'>; label: string; months: number; startMonth: number }[] = [
  { kind: 'quarter', label: 'Trimestre', months: 3, startMonth: 1 },
  { kind: 'four', label: 'Cuatrimestre', months: 4, startMonth: 1 },
  { kind: 'half', label: 'Semestre', months: 6, startMonth: 1 },
  { kind: 'year', label: 'Año', months: 12, startMonth: 1 },
  { kind: 'course', label: 'Curso', months: 12, startMonth: 9 },
]

export interface Range {
  from: string
  to: string
}

/** Periodo de tipo `kind` que contiene el mes `ym` (AAAA-MM) */
export function periodOf(kind: Exclude<PeriodKind, 'custom'>, ym: string): Range {
  const p = PERIODS.find((x) => x.kind === kind)!
  const [y, m] = ym.split('-').map(Number)
  const idx = y * 12 + (m - 1) - (p.startMonth - 1)
  const start = idx - (((idx % p.months) + p.months) % p.months) + (p.startMonth - 1)
  const from = `${Math.floor(start / 12)}-${String((start % 12) + 1).padStart(2, '0')}`
  return { from, to: addMonths(from, p.months - 1) }
}

/** Mueve el rango hacia atrás (-1) o hacia delante (+1) tantos meses como dura */
export function shiftRange(r: Range, dir: -1 | 1): Range {
  const len = monthRange(r.from, r.to).length
  return { from: addMonths(r.from, dir * len), to: addMonths(r.to, dir * len) }
}

/** Ordena el rango si el usuario puso "desde" después de "hasta" */
export function normalizeRange(r: Range): Range {
  return r.from <= r.to ? r : { from: r.to, to: r.from }
}

export interface MonthRow {
  month: string
  income: number
  expense: number
  net: number
}

export interface RangeSummary {
  months: MonthRow[]
  income: number
  expense: number
  fixedExpense: number
  net: number
  /** pagos de deuda recibidos (no cuentan en el balance) */
  debtPaid: number
  /** % de los ingresos que te ha sobrado; null si no hubo ingresos */
  savingsRate: number | null
  /** meses ya empezados dentro del rango (para las medias) */
  elapsed: number
  avgExpense: number
  avgNet: number
  byCategory: { id: string; name: string; icon: string; color: string; value: number }[]
}

/** Resumen de varios meses: suma mes a mes con las mismas reglas que el resumen del mes */
export function summarizeRange(txs: Transaction[], r: Range, categories: Category[], now: string): RangeSummary {
  const months = monthRange(r.from, r.to).map((m) => {
    const s = summarize(txs, m)
    return { month: m, income: s.income, expense: s.expense, net: s.net, fixedExpense: s.fixedExpense, debtPaid: s.debtPaid }
  })
  const sum = (k: 'income' | 'expense' | 'net' | 'fixedExpense' | 'debtPaid') => months.reduce((a, x) => a + x[k], 0)
  const income = sum('income')
  const net = sum('net')
  const elapsed = Math.max(1, months.filter((x) => x.month <= now).length)

  const cats = new Map(categories.map((c) => [c.id, c]))
  const map = new Map<string, number>()
  for (const t of txs) {
    const m = t.date.slice(0, 7)
    if (t.kind !== 'expense' || m < r.from || m > r.to || ownAmount(t) <= 0) continue
    map.set(t.category_id ?? '', (map.get(t.category_id ?? '') ?? 0) + ownAmount(t))
  }
  const byCategory = [...map.entries()]
    .map(([id, value]) => {
      const c = cats.get(id)
      return { id, name: c?.name ?? 'Sin categoría', icon: c?.icon ?? '🏷️', color: c?.color ?? '#94a3b8', value }
    })
    .sort((a, b) => b.value - a.value)

  return {
    months: months.map(({ month, income, expense, net }) => ({ month, income, expense, net })),
    income,
    expense: sum('expense'),
    fixedExpense: sum('fixedExpense'),
    net,
    debtPaid: sum('debtPaid'),
    savingsRate: income > 0 ? (net / income) * 100 : null,
    elapsed,
    avgExpense: sum('expense') / elapsed,
    avgNet: net / elapsed,
    byCategory,
  }
}

/** Metas de ahorro e inversión sumadas mes a mes (cada mes con sus ingresos, como en Inicio) */
export function goalsInRange(txs: Transaction[], r: Range, st: Settings, now: string) {
  let save = 0
  let invest = 0
  for (const m of monthRange(r.from, r.to)) {
    if (m > now) break
    const { income } = summarize(txs, m)
    save += goal(st.savings_mode, st.savings_value, income)
    invest += goal(st.invest_mode, st.invest_value, income)
  }
  return { save, invest }
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "octubre – diciembre 2026", "septiembre 2026 – agosto 2027" o "octubre 2026" */
export function rangeLabel(r: Range) {
  if (r.from === r.to) return monthName(r.from)
  const [fy, fm] = r.from.split('-').map(Number)
  const [ty, tm] = r.to.split('-').map(Number)
  return fy === ty ? `${MONTHS[fm - 1]} – ${MONTHS[tm - 1]} ${ty}` : `${monthName(r.from)} – ${monthName(r.to)}`
}
