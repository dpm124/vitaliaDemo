import type { Economy, Position, Settings, Snapshot, Transaction } from './types'
import { POSITION_TYPES } from './types'
import { addMonths, money, monthRange } from '../../core/format'

export interface MonthSummary {
  month: string
  income: number
  expense: number
  fixedIncome: number
  fixedExpense: number
  net: number
  /** pagos de deuda de meses anteriores recibidos este mes (no cuentan en income ni en net) */
  debtPaid: number
}

export function summarize(txs: Transaction[], month: string): MonthSummary {
  const s: MonthSummary = { month, income: 0, expense: 0, fixedIncome: 0, fixedExpense: 0, net: 0, debtPaid: 0 }
  for (const t of txs) {
    if (!t.date.startsWith(month)) continue
    if (t.kind === 'income' && t.is_debt_payment) {
      s.debtPaid += t.amount
    } else if (t.kind === 'income') {
      s.income += t.amount
      if (t.is_fixed) s.fixedIncome += t.amount
    } else {
      s.expense += t.amount
      if (t.is_fixed) s.fixedExpense += t.amount
    }
  }
  s.net = s.income - s.expense
  return s
}

export function monthsWithData(txs: Transaction[], until: string) {
  const first = txs.reduce((m, t) => (t.date.slice(0, 7) < m ? t.date.slice(0, 7) : m), until)
  return monthRange(first, until)
}

/** Objetivo del mes: cantidad fija o % de los ingresos del mes */
export function goal(mode: Settings['savings_mode'], value: number, income: number) {
  return mode === 'fixed' ? value : (income * value) / 100
}

/**
 * Liquidación de una economía financiada por otros (p. ej. padres).
 * carry = lo que arrastra del mes anterior (positivo = sobra dinero suyo, negativo = me deben).
 * balance = carry + pagos de deuda + ingresos - gastos del mes. Positivo: "les debo" (o se descuenta el mes siguiente). Negativo: "me deben".
 */
export interface SettlementRow extends MonthSummary {
  carry: number
  balance: number
}
export function settlement(txs: Transaction[], economy: Economy, until: string): SettlementRow[] {
  const own = txs.filter((t) => t.economy_id === economy.id)
  if (!own.length) return []
  return monthsWithData(own, until).reduce<SettlementRow[]>((rows, m) => {
    const carry = rows.length ? rows[rows.length - 1].balance : 0
    const s = summarize(own, m)
    rows.push({ ...s, carry, balance: carry + s.debtPaid + s.net })
    return rows
  }, [])
}

/**
 * Texto del saldo acumulado con quien paga una economía (p. ej. los padres).
 * balance > 0: sobra dinero suyo, hay que devolvérselo. balance < 0: te lo tienen que pagar a ti.
 */
export function settlementText(balance: number, who: string, me?: string) {
  const w = who || 'ellos'
  const name = firstName(me)
  if (Math.abs(balance) < 0.005) return 'Estáis en paz'
  return balance > 0
    ? `A pagar ${name ? `por ${name} ` : ''}a ${w}: ${money(balance)}`
    : `A pagar a ${name || 'ti'}: ${money(-balance)}`
}
/** "Alex García" → "Alex". Si el nombre es un email o está vacío, no se usa. */
export function firstName(full?: string) {
  const f = (full ?? '').trim().split(/\s+/)[0] ?? ''
  return f && !f.includes('@') ? cap(f) : ''
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Serie temporal del patrimonio a partir de las fotos de cada posición (último valor conocido por mes) */
export function wealthHistory(positions: Position[], snaps: Snapshot[], until: string) {
  if (!snaps.length) return []
  const byPos = new Map<string, Snapshot[]>()
  for (const s of [...snaps].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!byPos.has(s.position_id)) byPos.set(s.position_id, [])
    byPos.get(s.position_id)!.push(s)
  }
  const first = snaps.reduce((m, s) => (s.date < m ? s.date : m), until + '-31').slice(0, 7)
  const posType = new Map(positions.map((p) => [p.id, p.type]))
  return monthRange(first, until).map((m) => {
    const end = addMonths(m, 1) + '-01'
    let safe = 0
    let invest = 0
    for (const [pid, list] of byPos) {
      const type = posType.get(pid)
      if (!type) continue
      let last: Snapshot | undefined
      for (const s of list) if (s.date < end) last = s
      if (!last) continue
      if (POSITION_TYPES[type].safe) safe += last.balance
      else invest += last.balance
    }
    return { month: m, safe, invest, total: safe + invest }
  })
}
