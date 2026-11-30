import { describe, expect, it } from 'vitest'
import { firstName, goal, monthsWithData, settlement, settlementText, summarize, wealthHistory } from './calc'
import { parseBackup } from './validate'
import type { Economy, Position, Snapshot, Transaction } from './types'

const tx = (p: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(),
  economy_id: 'uni',
  kind: 'expense',
  date: '2026-09-10',
  description: '',
  category_id: null,
  amount: 0,
  is_fixed: false,
  recurring_id: null,
  ...p,
})
const uni: Economy = { id: 'uni', name: 'Universidad', color: '#0ea5e9', settlement: true, settlement_label: 'mis padres', sort: 0 }

describe('resumen del mes', () => {
  it('separa ingresos, gastos y fijos', () => {
    const s = summarize(
      [
        tx({ kind: 'income', amount: 100, is_fixed: true }),
        tx({ amount: 30 }),
        tx({ amount: 20, is_fixed: true }),
        tx({ amount: 999, date: '2026-10-01' }),
      ],
      '2026-09',
    )
    expect(s).toMatchObject({ income: 100, expense: 50, fixedIncome: 100, fixedExpense: 20, net: 50 })
  })
  it('meta fija o porcentaje', () => {
    expect(goal('fixed', 150, 1000)).toBe(150)
    expect(goal('percent', 10, 1000)).toBe(100)
  })
  it('meses con datos desde el primero', () => {
    expect(monthsWithData([tx({ date: '2026-09-01' })], '2026-11')).toEqual(['2026-09', '2026-10', '2026-11'])
  })
})

describe('liquidación con los padres', () => {
  // Datos reales de Uni del Sheets: el saldo de noviembre debe ser −148,21 €
  const txs = [
    tx({ kind: 'income', amount: 360, date: '2026-09-01' }),
    tx({ amount: 364.66, date: '2026-09-15' }),
    tx({ kind: 'income', amount: 250, date: '2026-10-02' }),
    tx({ amount: 368.52, date: '2026-10-15' }),
    tx({ kind: 'income', amount: 335, date: '2026-11-01' }),
    tx({ amount: 360.03, date: '2026-11-15' }),
    tx({ economy_id: 'otra', amount: 1000, date: '2026-11-15' }),
  ]
  it('arrastra el saldo de un mes al siguiente', () => {
    const rows = settlement(txs, uni, '2026-11')
    expect(rows.map((r) => Math.round(r.balance * 100) / 100)).toEqual([-4.66, -123.18, -148.21])
    expect(Math.round(rows[2].carry * 100) / 100).toBe(-123.18)
  })
  it('sin movimientos no hay filas', () => {
    expect(settlement([], uni, '2026-11')).toEqual([])
  })
})

describe('historial de patrimonio', () => {
  const positions: Position[] = [
    { id: 'p1', entity_id: 'e', type: 'current', label: '', balance: 0, notes: '', updated_at: '2026-11-01' },
    { id: 'p2', entity_id: 'e', type: 'investment', label: '', balance: 0, notes: '', updated_at: '2026-11-01' },
  ]
  const snaps: Snapshot[] = [
    { id: 's1', position_id: 'p1', date: '2026-09-05', balance: 100 },
    { id: 's2', position_id: 'p2', date: '2026-10-05', balance: 500 },
    { id: 's3', position_id: 'p2', date: '2026-11-05', balance: 450 },
    { id: 's4', position_id: 'borrada', date: '2026-11-05', balance: 1e6 },
  ]
  it('usa el último valor conocido de cada saldo en cada mes y separa seguro de inversión', () => {
    expect(wealthHistory(positions, snaps, '2026-11')).toEqual([
      { month: '2026-09', safe: 100, invest: 0, total: 100 },
      { month: '2026-10', safe: 100, invest: 500, total: 600 },
      { month: '2026-11', safe: 100, invest: 450, total: 550 },
    ])
  })
  it('sin fotos no hay historial', () => {
    expect(wealthHistory(positions, [], '2026-11')).toEqual([])
  })
})

describe('validación de importación', () => {
  const ok = {
    economies: [{ id: 'e1', name: 'Personal', color: '#6366f1', settlement: false, settlement_label: '', sort: 0 }],
    categories: [{ id: 'c1', name: 'Ocio', kind: 'expense', color: 'rojo', icon: '🎉', sort: 0, archived: false }],
    recurring: [{ id: 'r1', economy_id: 'e1', kind: 'income', description: 'Nómina', category_id: null, amount: '1000', day: 1, start_month: '2026-11', end_month: null, last_month: null, active: true }],
    transactions: [{ id: 't1', economy_id: 'e1', kind: 'expense', date: '2026-11-01', description: 'Cine', category_id: 'c1', amount: 12.345, is_fixed: false, recurring_id: null }],
    entities: [{ id: 'en1', name: 'Banco', notes: '', sort: 0 }],
    positions: [{ id: 'p1', entity_id: 'en1', type: 'investment', label: '', balance: -5, notes: '', updated_at: '2026-11-25' }],
    snapshots: [{ id: 's1', position_id: 'p1', date: '2026-11-25', balance: -5 }],
    settings: { savings_mode: 'percent', savings_value: 20, invest_mode: 'fixed', invest_value: 100 },
  }
  it('acepta un archivo correcto y normaliza valores', () => {
    const b = parseBackup(ok)
    expect(b.transactions![0].amount).toBe(12.35)
    expect(b.recurring![0].amount).toBe(1000)
    expect(b.categories![0].color).toBe('#64748b') // color no válido -> por defecto
    expect(b.settings?.savings_value).toBe(20)
  })
  it.each([
    ['no es un objeto', 'hola'],
    ['importe negativo', { ...ok, transactions: [{ ...ok.transactions[0], amount: -1 }] }],
    ['fecha mala', { ...ok, transactions: [{ ...ok.transactions[0], date: '2026-13-01' }] }],
    ['tipo inventado', { ...ok, transactions: [{ ...ok.transactions[0], kind: 'robo' }] }],
    ['texto demasiado largo', { ...ok, transactions: [{ ...ok.transactions[0], description: 'x'.repeat(201) }] }],
    ['nombre vacío', { ...ok, economies: [{ ...ok.economies[0], name: '  ' }] }],
    ['tipo de saldo inventado', { ...ok, positions: [{ ...ok.positions[0], type: 'cripto' }] }],
    ['porcentaje > 100', { ...ok, settings: { ...ok.settings, savings_value: 150 } }],
    ['lista que no es lista', { ...ok, transactions: 'x' }],
    ['mes de fijo malo', { ...ok, recurring: [{ ...ok.recurring[0], start_month: '2026-1' }] }],
    ['sin id', { ...ok, entities: [{ name: 'Banco' }] }],
    ['texto que no es texto', { ...ok, entities: [{ id: 'x', name: 42 }] }],
  ])('rechaza: %s', (_label, data) => {
    expect(() => parseBackup(data)).toThrow(/Archivo no válido/)
  })
  it('acepta listas vacías o ausentes', () => {
    expect(parseBackup({})).toMatchObject({ transactions: [], entities: [] })
  })
})

describe('texto de la liquidación', () => {
  it('usa el nombre del usuario', () => {
    expect(settlementText(-163.99, 'mis padres', 'Alex García')).toMatch(/^A pagar a Alex: 163,99/)
    expect(settlementText(20, 'mis padres', 'Diego')).toMatch(/^A pagar por Diego a mis padres: 20,00/)
    expect(settlementText(0, 'mis padres', 'Diego')).toBe('Estáis en paz')
  })
  it('sin nombre, habla en segunda persona', () => {
    expect(settlementText(-5, 'mis padres', '')).toMatch(/^A pagar a ti: 5,00/)
    expect(settlementText(5, 'mis padres')).toMatch(/^A pagar a mis padres: 5,00/)
    expect(firstName('ana@x.com')).toBe('')
  })
})

describe('pago de lo que te debían', () => {
  const eco: Economy = { id: 'uni', name: 'Universidad', color: '#0ea5e9', settlement: true, settlement_label: 'mis padres', sort: 0 }
  const txs = [
    tx({ date: '2026-10-05', amount: 123.18 }),
    tx({ date: '2026-11-01', kind: 'income', amount: 210 }),
    tx({ date: '2026-11-01', kind: 'income', amount: 125, is_debt_payment: true }),
    tx({ date: '2026-11-01', amount: 375.81 }),
  ]
  it('no cuenta como ingreso del mes', () => {
    const s = summarize(txs, '2026-11')
    expect(s.income).toBe(210)
    expect(s.debtPaid).toBe(125)
    expect(s.net).toBeCloseTo(-165.81)
  })
  it('sí rebaja la deuda acumulada', () => {
    const rows = settlement(txs, eco, '2026-11')
    expect(rows.at(-1)!.balance).toBeCloseTo(-163.99)
  })
})
