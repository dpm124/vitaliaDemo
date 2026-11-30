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
}

export interface Entity {
  id: string
  name: string
  notes: string
  sort: number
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

export type Tables = {
  economies: Economy
  categories: Category
  recurring: Recurring
  transactions: Transaction
  entities: Entity
  positions: Position
  snapshots: Snapshot
}
export type TableName = keyof Tables

export const POSITION_TYPES: Record<PositionType, { label: string; safe: boolean; color: string }> = {
  cash: { label: 'Efectivo', safe: true, color: '#10b981' },
  current: { label: 'Cuenta corriente', safe: true, color: '#3b82f6' },
  savings: { label: 'Ahorro', safe: true, color: '#8b5cf6' },
  investment: { label: 'Inversión', safe: false, color: '#f59e0b' },
}
