import { describe, expect, it } from 'vitest'
import { behindDate, firstName, goal, monthsWithData, settlement, settlementText, summarize, wealthFreshness, wealthHistory } from './calc'
import { goalsInRange, normalizeRange, periodOf, rangeLabel, shiftRange, summarizeRange } from './period'
import { parseBackup } from './validate'
import { billText, billTotal, pendingTotal } from './bills'
import { accounts, assignPayment, knownPeople, leftByTx, owedKind, owedTotal, pendingItems, withoutPayment, withPaid } from './owed'
import type { Economy, Position, Return, Snapshot, Transaction } from './types'
import { deadlineInfo, ledger, maxReturn, pendingReturns, realTxs } from './returns'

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

describe('saldos al día', () => {
  const pos = (id: string, updated_at: string): Position => ({ id, entity_id: 'e', type: 'current', label: '', balance: 10, notes: '', updated_at })
  it('si todos tienen la misma fecha, el total está al día', () => {
    const f = wealthFreshness([pos('a', '2026-12-01'), pos('b', '2026-12-01')])
    expect(f).toEqual({ latest: '2026-12-01', stale: [], upToDate: true })
  })
  it('marca los que se quedaron atrás, del más antiguo al más nuevo', () => {
    const f = wealthFreshness([pos('a', '2026-12-01'), pos('b', '2026-11-20'), pos('c', '2026-10-05')])
    expect(f.upToDate).toBe(false)
    expect(f.latest).toBe('2026-12-01')
    expect(f.stale.map((p) => p.id)).toEqual(['c', 'b'])
  })
  it('sin saldos no avisa', () => {
    expect(wealthFreshness([]).upToDate).toBe(true)
  })
  it('poner todo a hoy solo toca los de fecha anterior', () => {
    expect(behindDate([pos('a', '2026-12-02'), pos('b', '2026-12-01')], '2026-12-02').map((p) => p.id)).toEqual(['b'])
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
    ['nota demasiado larga', { ...ok, transactions: [{ ...ok.transactions[0], notes: 'x'.repeat(501) }] }],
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
  it('guarda la nota de un movimiento solo si tiene texto', () => {
    const conNota = parseBackup({ ...ok, transactions: [{ ...ok.transactions[0], notes: '  Cena con Ana  ' }] })
    expect(conNota.transactions![0].notes).toBe('Cena con Ana')
    const sinNota = parseBackup({ ...ok, transactions: [{ ...ok.transactions[0], notes: '' }] })
    expect(sinNota.transactions![0]).not.toHaveProperty('notes')
  })
  it('acepta listas vacías o ausentes', () => {
    expect(parseBackup({})).toMatchObject({ transactions: [], entities: [] })
  })
})

describe('texto de la liquidación', () => {
  it('usa el nombre del usuario', () => {
    expect(settlementText(-163.99, 'mis padres', 'Alex García')).toMatch(/^A pagar a Alex: 163,99/)
    expect(settlementText(20, 'mis padres', 'Alex')).toMatch(/^A pagar por Alex a mis padres: 20,00/)
    expect(settlementText(0, 'mis padres', 'Alex')).toBe('Estáis en paz')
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

describe('balance por periodo', () => {
  it('trimestre, cuatrimestre, semestre, año y curso alineados con el calendario', () => {
    expect(periodOf('quarter', '2026-11')).toEqual({ from: '2026-10', to: '2026-12' })
    expect(periodOf('quarter', '2026-01')).toEqual({ from: '2026-01', to: '2026-03' })
    expect(periodOf('four', '2026-08')).toEqual({ from: '2026-05', to: '2026-08' })
    expect(periodOf('four', '2026-09')).toEqual({ from: '2026-09', to: '2026-12' })
    expect(periodOf('half', '2026-07')).toEqual({ from: '2026-07', to: '2026-12' })
    expect(periodOf('year', '2026-05')).toEqual({ from: '2026-01', to: '2026-12' })
    expect(periodOf('course', '2026-12')).toEqual({ from: '2026-09', to: '2027-08' })
    expect(periodOf('course', '2026-03')).toEqual({ from: '2025-09', to: '2026-08' })
  })
  it('mueve el periodo y ordena un rango al revés', () => {
    expect(shiftRange({ from: '2026-10', to: '2026-12' }, 1)).toEqual({ from: '2027-01', to: '2027-03' })
    expect(shiftRange({ from: '2026-09', to: '2026-12' }, -1)).toEqual({ from: '2026-05', to: '2026-08' })
    expect(normalizeRange({ from: '2026-12', to: '2026-02' })).toEqual({ from: '2026-02', to: '2026-12' })
  })
  it('nombre del periodo', () => {
    expect(rangeLabel({ from: '2026-10', to: '2026-12' })).toBe('octubre – diciembre 2026')
    expect(rangeLabel({ from: '2026-09', to: '2027-08' })).toBe('septiembre 2026 – agosto 2027')
    expect(rangeLabel({ from: '2026-10', to: '2026-10' })).toBe('octubre 2026')
  })
  it('suma varios meses sin contar los pagos de deuda en el balance', () => {
    const txs = [
      tx({ kind: 'income', amount: 1000, date: '2026-10-01' }),
      tx({ amount: 300, date: '2026-10-05', category_id: 'c1', is_fixed: true }),
      tx({ kind: 'income', amount: 125, date: '2026-11-01', is_debt_payment: true }),
      tx({ amount: 100, date: '2026-11-05', category_id: 'c2' }),
      tx({ amount: 50, date: '2026-11-06', category_id: 'c1' }),
      tx({ amount: 999, date: '2026-09-30' }),
    ]
    const cats = [{ id: 'c1', name: 'Casa', kind: 'expense' as const, color: '#000', icon: '🏠', sort: 0, archived: false }]
    const s = summarizeRange(txs, { from: '2026-10', to: '2026-12' }, cats, '2026-11')
    expect(s).toMatchObject({ income: 1000, expense: 450, fixedExpense: 300, net: 550, debtPaid: 125, elapsed: 2, avgExpense: 225 })
    expect(Math.round(s.savingsRate!)).toBe(55)
    expect(s.months.map((m) => m.net)).toEqual([700, -150, 0])
    expect(s.byCategory.map((c) => [c.name, c.value])).toEqual([['Casa', 350], ['Sin categoría', 100]])
  })
  it('sin ingresos no hay tasa de ahorro', () => {
    expect(summarizeRange([], { from: '2026-10', to: '2026-10' }, [], '2026-11').savingsRate).toBeNull()
  })
  it('metas sumadas mes a mes, sin contar meses futuros', () => {
    const txs = [tx({ kind: 'income', amount: 1000, date: '2026-10-01' }), tx({ kind: 'income', amount: 500, date: '2026-11-01' })]
    const st = { savings_mode: 'percent' as const, savings_value: 10, invest_mode: 'fixed' as const, invest_value: 50, currency: 'EUR' }
    expect(goalsInRange(txs, { from: '2026-10', to: '2026-12' }, st, '2026-11')).toEqual({ save: 150, invest: 100 })
  })
})

describe('listas de cobro', () => {
  const bill = { id: 'b1', title: 'Pedidos Amazon', person: 'Laura', note: 'Por Bizum', date: '2026-12-02', paid_at: null, tx_id: null }
  const items = [
    { id: 'i1', bill_id: 'b1', description: 'Funda', amount: 12.99, date: '2026-11-28', link: '', sort: 0 },
    { id: 'i2', bill_id: 'b1', description: 'Cargador', amount: 19.99, date: null, link: 'https://amazon.es/x', sort: 1 },
  ]
  it('suma el total sin errores de redondeo', () => {
    expect(billTotal(items)).toBe(32.98)
    expect(billTotal([])).toBe(0)
  })
  it('texto para WhatsApp con total y nota', () => {
    const t = billText(bill, items)
    expect(t).toContain('*Pedidos Amazon*')
    expect(t).toContain('Para: Laura')
    expect(t).toContain('• Funda (28 nov): 12,99')
    expect(t).toContain('https://amazon.es/x')
    expect(t).toMatch(/\*Total: 32,98\s€\*/)
    expect(t.endsWith('Por Bizum')).toBe(true)
  })
  it('lo pendiente solo cuenta listas sin pagar', () => {
    const paid = { ...bill, id: 'b2', paid_at: '2026-12-03' }
    expect(pendingTotal([bill, paid], [...items, { ...items[0], id: 'i3', bill_id: 'b2', amount: 100 }])).toBe(32.98)
  })
  it('importa listas y rechaza enlaces raros', () => {
    const b = parseBackup({ bills: [{ ...bill, tx_id: 'x' }], bill_items: items })
    expect(b.bills?.[0].tx_id).toBeNull()
    expect(b.bill_items).toHaveLength(2)
    expect(() => parseBackup({ bills: [bill], bill_items: [{ ...items[0], link: 'javascript:alert(1)' }] })).toThrow(/enlace/)
  })
})

describe('lo que me deben', () => {
  // regalo de 60 € entre 3: pagas tú todo, Ana y Luis ponen 20 € cada uno y tu parte son 20 €
  const regalo = tx({
    id: 'r', date: '2026-12-01', amount: 60, owed_amount: 40, category_id: 'regalos',
    owed_split: [{ person: 'Ana', amount: 20, paid_at: '2026-12-02' }, { person: 'Luis', amount: 20, paid_at: null }],
  })
  const prestamo = tx({ id: 'p', date: '2026-11-20', amount: 50, owed_amount: 50, owed_split: [{ person: 'Marta', amount: 50, paid_at: null }] })
  const pedido = tx({ id: 'a', date: '2026-11-25', amount: 30, owed_amount: 30, owed_split: [{ person: ' marta ', amount: 30, paid_at: null }] })
  const bizum = tx({ id: 'b', date: '2026-12-02', kind: 'income', amount: 60, owed_amount: 60, owed_by: 'MARTA' })

  it('detecta las categorías Préstamo y Regalo (con o sin tilde)', () => {
    expect(owedKind({ name: 'Prestamos', kind: 'expense' })).toBe('loan')
    expect(owedKind({ name: 'Préstamo', kind: 'expense' })).toBe('loan')
    expect(owedKind({ name: 'Regalos', kind: 'expense' })).toBe('gift')
    expect(owedKind({ name: 'Regalo', kind: 'income' })).toBeNull()
    expect(owedKind({ name: 'Ocio', kind: 'expense' })).toBeNull()
  })
  it('solo tu parte cuenta como gasto y la devolución no cuenta como ingreso', () => {
    const s = summarize([regalo, tx({ date: '2026-12-03', kind: 'income', amount: 1000 }), bizum], '2026-12')
    expect(s).toMatchObject({ expense: 20, income: 1000, net: 980 })
    expect(summarize([prestamo, pedido], '2026-11').expense).toBe(0)
  })
  it('el regalo cuenta en su categoría solo por tu parte', () => {
    const cats = [{ id: 'regalos', name: 'Regalo', kind: 'expense' as const, color: '#000', icon: '🎁', sort: 0, archived: false }]
    const s = summarizeRange([regalo, prestamo], { from: '2026-11', to: '2026-12' }, cats, '2026-12')
    expect(s.byCategory.map((c) => [c.name, c.value])).toEqual([['Regalo', 20]])
  })
  it('cuenta por persona: un Bizum sin asignar no paga nada solo, queda a su favor', () => {
    const list = accounts([regalo, prestamo, pedido, bizum])
    const marta = list.find((a) => a.key === 'marta')!
    expect(marta).toMatchObject({ person: 'MARTA', owed: 80, paid: 60, credit: 60, balance: 20 })
    expect(marta.items.map((i) => [i.tx.id, i.left, i.paid])).toEqual([['p', 50, null], ['a', 30, null]])
    expect(list.find((a) => a.key === 'luis')).toMatchObject({ balance: 20 })
    expect(list.find((a) => a.key === 'ana')).toMatchObject({ balance: 0 })
    expect(leftByTx([regalo, prestamo, pedido, bizum]).get('r')).toBe(20)
    expect(pendingItems([regalo, prestamo, pedido, bizum]).map((i) => [i.tx.id, i.person])).toEqual([['r', 'Luis'], ['a', ' marta '], ['p', 'Marta']])
  })
  it('asignar un pago a gastos concretos: cuadra, a medias y sobrante', () => {
    const marta = accounts([prestamo, pedido]).find((a) => a.key === 'marta')!
    const [p, a] = marta.items
    // 80 € justos para los dos
    const ok = assignPayment([p, a], [{ tx: 'b80', amount: 80 }])
    expect(ok.left).toBe(0)
    const b80 = tx({ id: 'b80', kind: 'income', date: '2026-12-02', amount: 80, owed_amount: 80, owed_by: 'Marta' })
    const paidAll = [{ ...prestamo, owed_split: ok.splits.get('p') }, { ...pedido, owed_split: ok.splits.get('a') }, b80]
    expect(accounts(paidAll).find((x) => x.key === 'marta')).toMatchObject({ owed: 0, credit: 0, balance: 0 })
    // 60 €: el préstamo entero y el pedido a medias (faltan 20)
    const half = assignPayment([p, a], [{ tx: 'b60', amount: 60 }])
    const b60 = { ...b80, id: 'b60', amount: 60, owed_amount: 60 }
    const acc = accounts([{ ...prestamo, owed_split: half.splits.get('p') }, { ...pedido, owed_split: half.splits.get('a') }, b60]).find((x) => x.key === 'marta')!
    expect(acc.items.map((i) => [i.tx.id, i.left, i.paid])).toEqual([['p', 0, 'bizum'], ['a', 20, 'partial']])
    // 100 € para solo el pedido: sobran 70 a su favor
    const extra = assignPayment([a], [{ tx: 'b100', amount: 100 }])
    expect(extra.left).toBe(70)
    const b100 = { ...b80, id: 'b100', amount: 100, owed_amount: 100 }
    expect(accounts([prestamo, { ...pedido, owed_split: extra.splits.get('a') }, b100]).find((x) => x.key === 'marta')).toMatchObject({ owed: 50, credit: 70, balance: -20 })
    // si borras el pago, lo asignado vuelve a estar pendiente
    expect(accounts([{ ...prestamo, owed_split: ok.splits.get('p') }, pedido]).find((x) => x.key === 'marta')!.owed).toBe(80)
    expect(withoutPayment({ ...prestamo, owed_split: ok.splits.get('p') }, 'b80')[0].paid_by).toEqual([])
  })
  it('marcar una parte como pagada', () => {
    expect(withPaid(regalo, 1, '2026-12-05')[1]).toEqual({ person: 'Luis', amount: 20, paid_at: '2026-12-05' })
    expect(withPaid(regalo, 0, null)[0].paid_at).toBeNull()
  })
  it('total que te deben sin contar dos veces lo que ya está en una lista', () => {
    const bill = { id: 'b1', title: 'Pedidos', person: 'Marta', note: '', date: '2026-12-02', paid_at: null, tx_id: null }
    const items = [
      { id: 'i1', bill_id: 'b1', description: 'Pedido', amount: 20, date: null, link: '', sort: 0, tx_id: 'a' },
      { id: 'i2', bill_id: 'b1', description: 'Otra cosa', amount: 5, date: null, link: '', sort: 1 },
    ]
    expect(owedTotal([regalo, prestamo, pedido, bizum], [bill], items)).toBe(45)
    expect(owedTotal([regalo, prestamo, pedido, bizum], [{ ...bill, paid_at: '2026-12-02' }], items)).toBe(40)
  })
  it('nombres conocidos sin repetir', () => {
    expect(knownPeople([prestamo, pedido, regalo])).toEqual(['Ana', 'Luis', 'marta'])
  })
  it('importa el reparto y rechaza más de lo que costó', () => {
    const b = parseBackup({ transactions: [{ ...regalo }], bill_items: [{ id: 'i', bill_id: 'x', description: 'a', amount: 1, link: '', sort: 0, tx_id: 'r' }] })
    expect(b.transactions?.[0]).toMatchObject({ owed_amount: 40, owed_split: regalo.owed_split })
    expect(b.bill_items?.[0].tx_id).toBe('r')
    expect(parseBackup({ transactions: [tx({ amount: 5 })] }).transactions?.[0].owed_amount).toBeUndefined()
    expect(() => parseBackup({ transactions: [tx({ amount: 5, owed_split: [{ person: 'A', amount: 3, paid_at: null }, { person: 'B', amount: 3, paid_at: null }] })] })).toThrow(/te deben/)
  })
})

describe('devoluciones', () => {
  const ret = (p: Partial<Return>): Return => ({
    id: Math.random().toString(), economy_id: 'uni', tx_id: null, description: 'Paquete', store: 'Amazon', amount: 0,
    date: '2026-12-03', status: 'pending', sent_at: null, refunded_at: null, notes: '', ...p,
  })
  const shoes = tx({ id: 'z', amount: 60, date: '2026-12-03' })
  const food = tx({ amount: 40, date: '2026-12-05' })

  it('un gasto marcado a devolver deja de contar desde que se apunta, y al reembolsar no cambia', () => {
    const before = summarize([shoes, food], '2026-12').expense
    const pending = summarize(ledger([shoes, food], [ret({ tx_id: 'z', amount: 60 })]), '2026-12')
    const refunded = summarize(ledger([shoes, food], [ret({ tx_id: 'z', amount: 60, status: 'refunded' })]), '2026-12')
    expect(before).toBe(100)
    expect(pending.expense).toBe(40)
    expect(refunded.expense).toBe(40)
    expect(refunded.income).toBe(0)
  })

  it('devolución parcial y nunca más que el gasto', () => {
    expect(summarize(ledger([shoes], [ret({ tx_id: 'z', amount: 20 })]), '2026-12').expense).toBe(40)
    expect(summarize(ledger([shoes], [ret({ tx_id: 'z', amount: 999 })]), '2026-12').expense).toBe(0)
  })

  it('una devolución suelta resta en el mes de su fecha y en su libreta', () => {
    const l = ledger([food], [ret({ amount: 15, date: '2026-12-01' })])
    expect(summarize(l, '2026-12').expense).toBe(25)
    expect(summarize(l, '2026-11').expense).toBe(0)
    expect(realTxs(l)).toHaveLength(1)
    expect(settlement(l, uni, '2026-12').pop()?.balance).toBe(-25)
  })

  it('el balance por categorías no cuenta lo devuelto', () => {
    const l = ledger([tx({ amount: 60, date: '2026-12-03', category_id: 'ropa', id: 'y' })], [ret({ tx_id: 'y', amount: 60 }), ret({ amount: 5 })])
    const s = summarizeRange(l, { from: '2026-12', to: '2026-12' }, [], '2026-12')
    expect(s.expense).toBe(-5)
    expect(s.byCategory).toHaveLength(0)
  })

  it('pendientes: suma lo que falta por reembolsar', () => {
    const p = pendingReturns([ret({ amount: 10 }), ret({ amount: 5, status: 'sent' }), ret({ amount: 7, status: 'refunded' })])
    expect(p.total).toBe(15)
    expect(p.list).toHaveLength(2)
  })

  it('fecha límite: vencida, pronto o con tiempo, y las que vencen antes primero', () => {
    expect(deadlineInfo({ deadline: '2026-12-01', status: 'pending' }, '2026-12-03')).toMatchObject({ days: -2, tone: 'late' })
    expect(deadlineInfo({ deadline: '2026-12-03', status: 'pending' }, '2026-12-03')).toMatchObject({ days: 0, tone: 'soon', text: 'Último día hoy' })
    expect(deadlineInfo({ deadline: '2026-12-20', status: 'pending' }, '2026-12-03')).toMatchObject({ tone: 'ok' })
    expect(deadlineInfo({ deadline: '2026-12-01', status: 'sent' }, '2026-12-03')).toBeNull()
    expect(deadlineInfo({ deadline: null, status: 'pending' }, '2026-12-03')).toBeNull()
    const order = pendingReturns([ret({ id: 'sin', amount: 1 }), ret({ id: 'tarde', amount: 1, deadline: '2026-12-20' }), ret({ id: 'pronto', amount: 1, deadline: '2026-12-05' })])
    expect(order.list.map((r) => r.id)).toEqual(['pronto', 'tarde', 'sin'])
  })

  it('lo máximo a devolver es tu parte del gasto', () => {
    expect(maxReturn(tx({ amount: 30, owed_amount: 10 }))).toBe(20)
  })

  it('se importan y validan', () => {
    const b = parseBackup({ economies: [], returns: [{ id: '1', economy_id: 'e', description: 'Funda', amount: 9.99, date: '2026-12-01', status: 'sent', deadline: '2026-12-31', place: 'Correos' }] })
    expect(b.returns?.[0]).toMatchObject({ tx_id: null, store: '', status: 'sent', amount: 9.99, deadline: '2026-12-31', place: 'Correos' })
    expect(() => parseBackup({ returns: [{ id: '1', economy_id: 'e', description: 'X', amount: 1, date: '2026-12-01', status: 'perdida' }] })).toThrow()
    expect(() => parseBackup({ returns: [{ id: '1', economy_id: 'e', description: 'X', amount: 0, date: '2026-12-01' }] })).toThrow()
  })
})
