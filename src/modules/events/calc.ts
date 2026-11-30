import type { EventItem, EventMusician, Expense, Payment, Recurring } from './types'

const round = (n: number) => Math.round(n * 100) / 100

/** Lo cobrado de cada evento (sin contar los pagos solo previstos) */
export function paidByEvent(payments: Payment[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const p of payments) if (p.received !== false) m.set(p.event_id, round((m.get(p.event_id) ?? 0) + Number(p.amount)))
  return m
}

export interface Money {
  /** lo que ya tienes */
  paid: number
  /** lo que aún te deben */
  pending: number
  /** lo que tendrás cuando pasen todos los eventos (cobrado + pendiente) */
  expected: number
}

/** Cuentas de un evento. Si te pagaron de más, no queda nada pendiente. */
export function eventMoney(e: EventItem, paid: number): Money {
  const pending = round(Math.max(0, Number(e.total) - paid))
  return { paid: round(paid), pending, expected: round(paid + pending) }
}

/** Las tres cifras del negocio: ya cobrado, pendiente y total esperado */
export function summary(events: EventItem[], payments: Payment[]): Money {
  const paidMap = paidByEvent(payments)
  let paid = 0
  let pending = 0
  for (const e of events) {
    const m = eventMoney(e, paidMap.get(e.id) ?? 0)
    paid += m.paid
    pending += m.pending
  }
  return { paid: round(paid), pending: round(pending), expected: round(paid + pending) }
}

export type Status = 'paid' | 'pending' | 'late'

/** Pagado del todo, pendiente, o el evento ya pasó y aún te deben algo */
export function status(e: EventItem, m: Money, today: string): Status {
  if (m.pending <= 0) return 'paid'
  return e.event_date && e.event_date < today ? 'late' : 'pending'
}

/** Ordena por fecha del evento; los que no tienen fecha, al final */
export const byDate = (a: EventItem, b: EventItem) => (a.event_date ?? '9999').localeCompare(b.event_date ?? '9999') || a.name.localeCompare(b.name)

/** Eventos a los que aún les queda algo por pagar, por fecha (los atrasados primero) */
export function toCollect(events: EventItem[], payments: Payment[]) {
  const paidMap = paidByEvent(payments)
  return events
    .map((e) => ({ event: e, money: eventMoney(e, paidMap.get(e.id) ?? 0) }))
    .filter((x) => x.money.pending > 0)
    .sort((a, b) => byDate(a.event, b.event))
}

export interface MonthRow {
  /** YYYY-MM */
  month: string
  /** total acordado de los eventos de ese mes */
  total: number
  count: number
}

/** Crecimiento por mes de un año, contando cada evento en el mes en que se celebra */
export function monthsOf(events: EventItem[], year: number): MonthRow[] {
  const rows: MonthRow[] = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, '0')}`, total: 0, count: 0 }))
  for (const e of events) {
    if (!e.event_date || Number(e.event_date.slice(0, 4)) !== year) continue
    const r = rows[Number(e.event_date.slice(5, 7)) - 1]
    r.total = round(r.total + Number(e.total))
    r.count++
  }
  return rows
}

export interface YearRow {
  year: number
  total: number
  count: number
}

/** Total facturado y número de eventos por año (por fecha del evento), del más antiguo al más reciente */
export function years(events: EventItem[]): YearRow[] {
  const m = new Map<number, YearRow>()
  for (const e of events) {
    if (!e.event_date) continue
    const y = Number(e.event_date.slice(0, 4))
    const r = m.get(y) ?? { year: y, total: 0, count: 0 }
    r.total = round(r.total + Number(e.total))
    r.count++
    m.set(y, r)
  }
  return [...m.values()].sort((a, b) => a.year - b.year)
}

/** Diferencia en % respecto al año anterior; null si no hay con qué comparar */
export function growth(prev: number | undefined, cur: number): number | null {
  if (!prev) return null
  return Math.round(((cur - prev) / prev) * 100)
}

/** Días entre dos fechas YYYY-MM-DD (positivo si b es posterior) */
export function daysBetween(a: string, b: string) {
  const t = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
  return Math.round((t(b) - t(a)) / 86400000)
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']
/** "12 jun 2027" */
export function dateLabel(iso: string | null) {
  if (!iso) return 'Sin fecha'
  return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
}
/** "faltan 12 días", "hoy", "hace 3 días" */
export function whenLabel(today: string, iso: string | null) {
  if (!iso) return ''
  const d = daysBetween(today, iso)
  if (d === 0) return 'hoy'
  if (d === 1) return 'mañana'
  if (d === -1) return 'ayer'
  return d > 0 ? `faltan ${d} días` : `hace ${-d} días`
}

export interface Split {
  total: number
  musicians: number
  expenses: number
  /** lo que te queda a ti */
  mine: number
}

/** Reparto de un evento: músicos, gastos y lo que te queda */
export function eventSplit(e: EventItem, links: EventMusician[], expenses: Expense[]): Split {
  const musicians = round(links.filter((l) => l.event_id === e.id).reduce((s, l) => s + Number(l.fee), 0))
  const exp = round(expenses.filter((x) => x.event_id === e.id).reduce((s, x) => s + Number(x.amount), 0))
  return { total: Number(e.total), musicians, expenses: exp, mine: round(Number(e.total) - musicians - exp) }
}

export const NO_DATE = 'sin-fecha'

export interface FlowRow {
  /** YYYY-MM, o NO_DATE */
  month: string
  /** cobrado ese mes */
  received: number
  /** previsto que entre ese mes */
  expected: number
  /** a pagar a músicos (por la fecha del evento) */
  musicians: number
  /** gastos del negocio */
  expenses: number
  /** lo que te queda: entra − músicos − gastos */
  mine: number
}

/**
 * Dinero mes a mes: lo que entra (cobrado o previsto) y a dónde va.
 * Lo pendiente de un evento entra en la fecha de sus pagos previstos y, lo que quede, en la fecha del evento.
 * Lo de los músicos sale en el mes del evento; los gastos, en su fecha.
 */
export function cashflow(events: EventItem[], payments: Payment[], links: EventMusician[], expenses: Expense[], recurring: Recurring[] = []): FlowRow[] {
  const rows = new Map<string, FlowRow>()
  const row = (d: string | null) => {
    const k = d ? d.slice(0, 7) : NO_DATE
    let r = rows.get(k)
    if (!r) rows.set(k, (r = { month: k, received: 0, expected: 0, musicians: 0, expenses: 0, mine: 0 }))
    return r
  }
  const byId = new Map(events.map((e) => [e.id, e]))
  const paid = paidByEvent(payments)
  const planned = new Map<string, number>()
  for (const p of payments) {
    const e = byId.get(p.event_id)
    if (!e) continue
    if (p.received !== false) row(p.date ?? e.event_date).received += Number(p.amount)
    else {
      // un previsto nunca suma más de lo que falta por cobrar
      const left = Math.max(0, Number(e.total) - (paid.get(e.id) ?? 0) - (planned.get(e.id) ?? 0))
      const a = Math.min(left, Number(p.amount))
      planned.set(e.id, (planned.get(e.id) ?? 0) + a)
      if (a > 0) row(p.date ?? e.event_date).expected += a
    }
  }
  for (const e of events) {
    const rest = Number(e.total) - (paid.get(e.id) ?? 0) - (planned.get(e.id) ?? 0)
    if (rest > 0) row(e.event_date).expected += rest
  }
  for (const l of links) {
    const e = byId.get(l.event_id)
    if (e && Number(l.fee) > 0) row(e.event_date).musicians += Number(l.fee)
  }
  for (const x of expenses) row(x.date).expenses += Number(x.amount)
  // meses de gastos fijos aún sin pagar: salen en su mes
  for (const r of recurring) for (const m of fixedMonths(r, expenses)) if (!m.paid) row(`${m.month}-01`).expenses += Number(r.amount)
  return [...rows.values()]
    .map((r) => {
      const out = { ...r, received: round(r.received), expected: round(r.expected), musicians: round(r.musicians), expenses: round(r.expenses) }
      return { ...out, mine: round(out.received + out.expected - out.musicians - out.expenses) }
    })
    .sort((a, b) => (a.month === NO_DATE ? 1 : b.month === NO_DATE ? -1 : a.month.localeCompare(b.month)))
}

export type IssueKind = 'overpaid' | 'overplanned' | 'oversplit'

export interface Issue {
  kind: IssueKind
  /** cuánto se pasa */
  amount: number
  text: string
}

/**
 * Comprueba que las cuentas de un evento cuadran:
 * - lo cobrado no pasa del total acordado,
 * - lo cobrado más lo previsto no pasa del total,
 * - lo de músicos más los gastos no pasa del total.
 */
export function checkEvent(e: EventItem, payments: Payment[], links: EventMusician[], expenses: Expense[]): Issue[] {
  const mine = payments.filter((p) => p.event_id === e.id)
  const got = round(mine.filter((p) => p.received !== false).reduce((s, p) => s + Number(p.amount), 0))
  const planned = round(mine.filter((p) => p.received === false).reduce((s, p) => s + Number(p.amount), 0))
  const total = Number(e.total)
  const out: Issue[] = []
  if (got > total) out.push({ kind: 'overpaid', amount: round(got - total), text: `Te han pagado ${fmt(got - total)} más de lo acordado (${fmt(got)} de ${fmt(total)}).` })
  else if (planned > 0 && got + planned > total) out.push({ kind: 'overplanned', amount: round(got + planned - total), text: `Lo cobrado más lo previsto suma ${fmt(got + planned)}, ${fmt(got + planned - total)} más que el total (${fmt(total)}).` })
  const split = eventSplit(e, links, expenses)
  if (split.musicians + split.expenses > total)
    out.push({ kind: 'oversplit', amount: round(split.musicians + split.expenses - total), text: `Músicos y gastos (${fmt(split.musicians + split.expenses)}) superan el total del evento (${fmt(total)}): pierdes dinero.` })
  return out
}

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const fmt = (n: number) => eur.format(round(n))

/** Meses de un gasto fijo, YYYY-MM */
export function recurringMonthList(r: Recurring): string[] {
  const [y, m] = r.start_month.split('-').map(Number)
  return Array.from({ length: r.months }, (_, i) => {
    const d = new Date(y, m - 1 + i, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

/** Cada mes de un gasto fijo y si ya está pagado (tachado) */
export function fixedMonths(r: Recurring, expenses: Expense[]) {
  const paid = new Map(expenses.filter((x) => x.recurring_id === r.id).map((x) => [x.date.slice(0, 7), x.id]))
  return recurringMonthList(r).map((month) => ({ month, paid: paid.has(month), expenseId: paid.get(month) ?? null }))
}

const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Meses de gastos fijos aún sin pagar, sumados por mes y en orden («dic 105 €») */
export function fixedLeft(recurring: Recurring[], expenses: Expense[]): { month: string; label: string; amount: number }[] {
  const by = new Map<string, number>()
  for (const r of recurring) for (const m of fixedMonths(r, expenses)) if (!m.paid) by.set(m.month, (by.get(m.month) ?? 0) + Number(r.amount))
  return [...by]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, amount]) => ({ month, label: `${MONTH_SHORT[Number(month.slice(5, 7)) - 1]}${month.slice(0, 4) === new Date().getFullYear().toString() ? '' : ` ${month.slice(2, 4)}`}`, amount: round(amount) }))
}

export interface Available {
  /** cobrado de todos los eventos */
  received: number
  /** gastos ya pagados (de eventos, generales y meses de gastos fijos) */
  spent: number
  /** ya pagado a músicos */
  paidMusicians: number
  /** tu parte que ya pasaste a Economía */
  sent: number
  /** dinero del negocio que tienes ahora */
  holds: number
  /** lo que aún debes a músicos */
  owedMusicians: number
  /** meses de gastos fijos que quedan por pagar */
  owedFixed: number
  /** lo que puedes gastar sin dejar de cubrir lo anterior */
  free: number
  /** lo que aún te van a pagar */
  pending: number
}

/** Lo que puedes gastar: lo que tienes del negocio menos lo reservado para músicos y gastos fijos */
export function available(events: EventItem[], payments: Payment[], links: EventMusician[], expenses: Expense[], recurring: Recurring[]): Available {
  const received = round(payments.filter((p) => p.received !== false && events.some((e) => e.id === p.event_id)).reduce((s, p) => s + Number(p.amount), 0))
  const spent = round(expenses.reduce((s, x) => s + Number(x.amount), 0))
  const paidMusicians = round(links.filter((l) => l.paid_out).reduce((s, l) => s + Number(l.fee), 0))
  const owedMusicians = round(links.filter((l) => !l.paid_out).reduce((s, l) => s + Number(l.fee), 0))
  const sent = round(events.reduce((s, e) => s + (e.econ_tx_id ? Number(e.econ_amount ?? 0) : 0), 0))
  const owedFixed = round(recurring.reduce((s, r) => s + fixedMonths(r, expenses).filter((m) => !m.paid).length * Number(r.amount), 0))
  const holds = round(received - spent - paidMusicians - sent)
  return { received, spent, paidMusicians, sent, holds, owedMusicians, owedFixed, free: round(holds - owedMusicians - owedFixed), pending: summary(events, payments).pending }
}

/** Lo que sueles pagar a cada músico: su cachet del evento más reciente (por fecha) en el que cobró algo */
export function usualFees(events: EventItem[], links: EventMusician[]): Map<string, number> {
  const date = new Map(events.map((e) => [e.id, e.event_date ?? '']))
  const best = new Map<string, { d: string; fee: number }>()
  for (const l of links) {
    if (!(Number(l.fee) > 0)) continue
    const d = date.get(l.event_id) ?? ''
    const cur = best.get(l.musician_id)
    if (!cur || d >= cur.d) best.set(l.musician_id, { d, fee: Number(l.fee) })
  }
  return new Map([...best].map(([k, v]) => [k, v.fee]))
}
