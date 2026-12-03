export type Kind = 'expense' | 'income'
export type Mode = 'fixed' | 'percent'
export type PositionType = 'cash' | 'current' | 'savings' | 'investment'

export interface Settings {
  user_id?: string
  savings_mode: Mode
  savings_value: number
  invest_mode: Mode
  invest_value: number
  currency: string
}

export interface Economy {
  id: string
  name: string
  color: string
  settlement: boolean
  settlement_label: string
  sort: number
}

export interface Category {
  id: string
  name: string
  kind: Kind
  color: string
  icon: string
  sort: number
  archived: boolean
}

export interface Recurring {
  id: string
  economy_id: string
  kind: Kind
  description: string
  category_id: string | null
  amount: number
  day: number
  start_month: string
  end_month: string | null
  last_month: string | null
  active: boolean
}

export interface Transaction {
  id: string
  economy_id: string
  kind: Kind
  date: string
  description: string
  category_id: string | null
  amount: number
  is_fixed: boolean
  recurring_id: string | null
  /** Solo ingresos de una libreta que paga otra persona: es el pago de lo que te debían de meses anteriores.
   *  No cuenta como ingreso del mes, pero sí rebaja la deuda acumulada. */
  is_debt_payment?: boolean
  /**
   * Parte del importe que es de otras personas (suma de `owed_split` en un gasto).
   * - Gasto (categoría Préstamo o Regalo): lo que te tienen que devolver. No cuenta como gasto tuyo.
   * - Ingreso: lo que te devuelve `owed_by` (un Bizum de un total). No cuenta como ingreso.
   */
  owed_amount?: number
  /** solo ingresos: quién te lo devuelve */
  owed_by?: string
  /** solo gastos: quién te debe cuánto y si ya te lo ha pagado */
  owed_split?: OwedShare[]
  /** Detalles opcionales además del concepto (hasta 500 caracteres). */
  notes?: string
  /**
   * Solo en memoria (no se guarda): devolución a una tienda enlazada con este gasto.
   * En `ledger` también hay filas sin gasto (devoluciones sueltas) con `amount` 0 y `ret.tx_id` null.
   */
  ret?: Return
}

/** Estado de una devolución: por devolver, devuelta (esperando el dinero) o reembolsada */
export type ReturnStatus = 'pending' | 'sent' | 'refunded'
export const RETURN_STATUS: Record<ReturnStatus, { label: string; short: string }> = {
  pending: { label: 'Por tramitar', short: 'Por tramitar' },
  sent: { label: 'Tramitada, esperando el dinero', short: 'Tramitada' },
  refunded: { label: 'Dinero recibido', short: 'Dinero recibido' },
}

/**
 * Devolución a una tienda (p. ej. un paquete de Amazon).
 * Desde que se apunta, su importe deja de contar como gasto; el reembolso no es un ingreso.
 */
export interface Return {
  id: string
  economy_id: string
  /** gasto que devuelves; null = devolución suelta (no encuentras el gasto) */
  tx_id: string | null
  description: string
  /** tienda (texto libre) */
  store: string
  /** lo que te tienen que reembolsar */
  amount: number
  /** fecha de la compra (cuenta en ese mes si va suelta) */
  date: string
  status: ReturnStatus
  sent_at: string | null
  refunded_at: string | null
  notes: string
  /** último día para devolverla (opcional; columna nueva: puede faltar si no se ha pegado el SQL) */
  deadline?: string | null
  /** dónde devolverla: tienda, punto de recogida, enlace… */
  place?: string
}

export interface OwedShare {
  /** nombre (texto libre; mayúsculas y espacios no importan) */
  person: string
  amount: number
  /** fecha en que te lo pagó (marcado a mano); null = pendiente */
  paid_at: string | null
  /** pagos (ingresos con `owed_by`) que has asignado a esta parte y cuánto de cada uno */
  paid_by?: PaidBy[]
}

/** Trozo de un pago (Bizum, efectivo…) asignado a un gasto concreto */
export interface PaidBy {
  /** id del ingreso del pago */
  tx: string
  amount: number
}

export interface Entity {
  id: string
  name: string
  notes: string
  sort: number
  /** color de su tarjeta (#rrggbb); si falta, se elige uno a partir del nombre */
  color?: string | null
}

export interface Position {
  id: string
  entity_id: string
  type: PositionType
  label: string
  balance: number
  notes: string
  updated_at: string
}

export interface Snapshot {
  id: string
  position_id: string
  date: string
  balance: number
}

/**
 * Movimiento de patrimonio: explica por qué cambia un saldo.
 * - transfer: dinero tuyo de una cuenta a otra (no es gasto ni beneficio). Sin `from` = viene de fuera; sin `to` = sale fuera.
 * - yield: rendimiento que genera `from` (dividendo, intereses; negativo = comisión). Llega a `to` (null = se queda en `from`).
 * - opening: dinero que habías metido en `to` hasta `date` (incluido). Si falta, se toma el primer saldo apuntado.
 */
export type WealthMoveKind = 'transfer' | 'yield' | 'opening'
export interface WealthMove {
  id: string
  kind: WealthMoveKind
  date: string
  from_position_id: string | null
  to_position_id: string | null
  amount: number
  /** ingreso de Movimientos enlazado (p. ej. un dividendo apuntado también como ingreso) */
  tx_id: string | null
  notes: string
}

/** Lista de cobro: cosas que te tiene que pagar alguien (p. ej. pedidos de Amazon) */
export interface Bill {
  id: string
  title: string
  /** a quién se la mandas (texto libre) */
  person: string
  note: string
  date: string
  /** fecha en que te la pagaron; null = pendiente */
  paid_at: string | null
  /** ingreso creado en Movimientos al cobrarla (si se eligió) */
  tx_id: string | null
}

export interface BillItem {
  id: string
  bill_id: string
  description: string
  amount: number
  date: string | null
  link: string
  sort: number
  /** gasto de Movimientos del que sale esta línea (lo que te deben de ese gasto) */
  tx_id?: string | null
}

export type Tables = {
  economies: Economy
  categories: Category
  recurring: Recurring
  transactions: Transaction
  entities: Entity
  positions: Position
  snapshots: Snapshot
  wealth_moves: WealthMove
  bills: Bill
  bill_items: BillItem
  returns: Return
}
export type TableName = keyof Tables

export const POSITION_TYPES: Record<PositionType, { label: string; safe: boolean; color: string }> = {
  cash: { label: 'Efectivo', safe: true, color: '#10b981' },
  current: { label: 'Cuenta corriente', safe: true, color: '#3b82f6' },
  savings: { label: 'Ahorro', safe: true, color: '#8b5cf6' },
  investment: { label: 'Inversión', safe: false, color: '#f59e0b' },
}

/** Colores para libretas y categorías */
/** Paleta de colores para categorías y economías (ver colors.ts) */
export { PALETTE as COLORS } from './colors'
