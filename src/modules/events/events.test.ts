import { describe, expect, it } from 'vitest'
import { available, cashflow, checkEvent, fixedMonths, eventMoney, eventSplit, growth, monthsOf, NO_DATE, status, summary, toCollect, usualFees, years } from './calc'
import type { EventItem, EventMusician, Expense, Payment, Recurring } from './types'
import { decode, encode, fromName, instrumentToDraw, KEYS, randomAvatar, SIZES } from './avatar'

const ev = (id: string, total: number, event_date: string | null = null): EventItem => ({ id, name: id, total, event_date, place: '', phone: '', requirements: '', note: '', econ_tx_id: null, econ_amount: null })
const pay = (event_id: string, amount: number): Payment => ({ id: `${event_id}${amount}`, event_id, amount, date: null, label: '', received: true })

describe('cobros', () => {
  it('700 € con señal de 200: tienes 200, te deben 500, esperas 700', () => {
    expect(summary([ev('a', 700)], [pay('a', 200)])).toEqual({ paid: 200, pending: 500, expected: 700 })
  })
  it('suma varios eventos', () => {
    const s = summary([ev('a', 700), ev('b', 1000), ev('c', 300)], [pay('a', 200), pay('b', 500), pay('b', 500)])
    expect(s).toEqual({ paid: 1200, pending: 800, expected: 2000 })
  })
  it('si pagan de más no queda pendiente negativo', () => {
    expect(eventMoney(ev('a', 100), 120)).toEqual({ paid: 120, pending: 0, expected: 120 })
  })
  it('estado: pagado, pendiente o ya pasó sin cobrar', () => {
    const today = '2026-11-25'
    expect(status(ev('a', 100), eventMoney(ev('a', 100), 100), today)).toBe('paid')
    expect(status(ev('a', 100, '2026-12-01'), eventMoney(ev('a', 100), 50), today)).toBe('pending')
    expect(status(ev('a', 100, '2026-11-01'), eventMoney(ev('a', 100), 50), today)).toBe('late')
  })
  it('por cobrar: solo con pendiente, por fecha y sin fecha al final', () => {
    const list = toCollect([ev('sin', 100), ev('b', 100, '2027-05-01'), ev('a', 100, '2027-01-01'), ev('pagado', 100, '2026-12-01')], [pay('pagado', 100)])
    expect(list.map((x) => x.event.id)).toEqual(['a', 'b', 'sin'])
  })
})

describe('crecimiento', () => {
  const events = [ev('a', 700, '2026-06-12'), ev('b', 1000, '2026-06-20'), ev('c', 900, '2027-06-01'), ev('d', 500)]
  it('cuenta por mes del evento', () => {
    const m = monthsOf(events, 2026)
    expect(m).toHaveLength(12)
    expect(m[5]).toEqual({ month: '2026-06', total: 1700, count: 2 })
    expect(m[0].count).toBe(0)
  })
  it('por año, sin los eventos sin fecha', () => {
    expect(years(events)).toEqual([
      { year: 2026, total: 1700, count: 2 },
      { year: 2027, total: 900, count: 1 },
    ])
    expect(growth(1700, 900)).toBe(-47)
    expect(growth(undefined, 900)).toBeNull()
  })
})

const link = (event_id: string, fee: number): EventMusician => ({ id: `${event_id}${fee}`, event_id, musician_id: 'm', fee, paid_out: false })
const exp = (event_id: string | null, amount: number, date: string): Expense => ({ id: `${event_id}${amount}`, event_id, amount, date, concept: 'x', econ_tx_id: null, recurring_id: null })

describe('reparto y dinero por mes', () => {
  it('un pago previsto no cuenta como cobrado', () => {
    expect(summary([ev('a', 700)], [pay('a', 200), { ...pay('a', 500), received: false }])).toEqual({ paid: 200, pending: 500, expected: 700 })
  })
  it('reparto: total − músicos − gastos del evento', () => {
    expect(eventSplit(ev('a', 1000), [link('a', 150), link('a', 150), link('b', 99)], [exp('a', 40, '2026-06-01'), exp(null, 30, '2026-06-01')])).toEqual({ total: 1000, musicians: 300, expenses: 40, mine: 660 })
  })
  it('dinero por mes: cobrado, previsto, músicos y gastos', () => {
    const events = [ev('a', 1000, '2027-06-12'), ev('b', 500)]
    const payments = [{ ...pay('a', 300), date: '2026-11-20' }, { ...pay('a', 400), date: '2027-03-01', received: false }]
    const rows = cashflow(events, payments, [link('a', 200)], [exp(null, 30, '2026-11-02')])
    const by = Object.fromEntries(rows.map((r) => [r.month, r]))
    expect(by['2026-11']).toMatchObject({ received: 300, expenses: 30, mine: 270 })
    expect(by['2027-03']).toMatchObject({ expected: 400 })
    expect(by['2027-06']).toMatchObject({ expected: 300, musicians: 200, mine: 100 })
    expect(by[NO_DATE]).toMatchObject({ expected: 500 })
    expect(rows.at(-1)!.month).toBe(NO_DATE)
  })
  it('un previsto mayor que lo pendiente no infla lo que entra', () => {
    const rows = cashflow([ev('a', 100, '2027-01-01')], [{ ...pay('a', 80), received: true, date: '2026-12-01' }, { ...pay('a', 500), received: false, date: '2026-12-15' }], [], [])
    expect(rows.reduce((s, r) => s + r.received + r.expected, 0)).toBe(100)
  })
})

describe('las cuentas cuadran', () => {
  it('sin problemas no avisa', () => {
    expect(checkEvent(ev('a', 700), [pay('a', 200), { ...pay('a', 500), received: false }], [], [])).toEqual([])
  })
  it('cobrado de más', () => {
    const i = checkEvent(ev('a', 700), [pay('a', 200), pay('a', 600)], [], [])
    expect(i.map((x) => [x.kind, x.amount])).toEqual([['overpaid', 100]])
  })
  it('previstos de más', () => {
    const i = checkEvent(ev('a', 700), [pay('a', 200), { ...pay('a', 600), received: false }], [], [])
    expect(i.map((x) => [x.kind, x.amount])).toEqual([['overplanned', 100]])
  })
  it('reparto mayor que el total', () => {
    const i = checkEvent(ev('a', 300), [], [link('a', 250)], [exp('a', 100, '2026-01-01')])
    expect(i.map((x) => [x.kind, x.amount])).toEqual([['oversplit', 50]])
  })
})

describe('gastos fijos y lo que puedes gastar', () => {
  const r: Recurring = { id: 'r', concept: 'bodas.net', amount: 30, start_month: '2026-11', months: 12, day: 1 }
  const paidNov: Expense = { ...exp(null, 30, '2026-11-01'), id: 'x1', recurring_id: 'r' }
  it('12 meses desde noviembre, el primero tachado', () => {
    const m = fixedMonths(r, [paidNov])
    expect(m).toHaveLength(12)
    expect(m[0]).toMatchObject({ month: '2026-11', paid: true })
    expect(m[2].month).toBe('2027-01')
    expect(m.filter((x) => x.paid)).toHaveLength(1)
  })
  it('los meses sin pagar salen como gasto en su mes', () => {
    const rows = cashflow([], [], [], [paidNov], [r])
    expect(rows.find((x) => x.month === '2026-11')!.expenses).toBe(30)
    expect(rows.find((x) => x.month === '2027-10')!.expenses).toBe(30)
    expect(rows.reduce((s, x) => s + x.expenses, 0)).toBe(360)
  })
  it('libre para gastar = cobrado − gastado − músicos − enviado − reservado', () => {
    const e = { ...ev('a', 1000, '2027-06-01'), econ_tx_id: 't', econ_amount: 100 }
    const a = available([e], [pay('a', 800)], [link('a', 200), { ...link('a', 50), id: 'l2', paid_out: true }], [paidNov], [r])
    // 800 − 30 − 50 − 100 = 620 que tienes; reservado 200 músicos + 11 × 30 fijos
    expect(a.holds).toBe(620)
    expect(a.owedMusicians).toBe(200)
    expect(a.owedFixed).toBe(330)
    expect(a.free).toBe(90)
    expect(a.pending).toBe(200)
  })
})

describe('cachet habitual', () => {
  it('usa lo que le pagaste en el evento más reciente y no cuenta los ceros', () => {
    const evs = [
      { id: 'a', event_date: '2026-05-01' },
      { id: 'b', event_date: '2026-09-01' },
      { id: 'c', event_date: '2026-10-01' },
    ] as EventItem[]
    const links = [
      { id: '1', event_id: 'b', musician_id: 'm', fee: 150, paid_out: false },
      { id: '2', event_id: 'a', musician_id: 'm', fee: 100, paid_out: false },
      { id: '3', event_id: 'c', musician_id: 'm', fee: 0, paid_out: false },
      { id: '4', event_id: 'a', musician_id: 'n', fee: 0, paid_out: false },
    ] as EventMusician[]
    const f = usualFees(evs, links)
    expect(f.get('m')).toBe(150)
    expect(f.has('n')).toBe(false)
  })
})

describe('avatares', () => {
  it('el mismo nombre da siempre el mismo avatar y se guarda y lee igual', () => {
    expect(fromName('Carlos')).toEqual(fromName(' carlos '))
    const r = randomAvatar(() => 0.99)
    expect(decode(encode(r), 'X')).toEqual(r)
  })
  it('un texto vacío o raro usa el del nombre', () => {
    expect(decode('', 'Lucía')).toEqual(fromName('Lucía'))
    expect(decode('<b>', 'Lucía')).toEqual(fromName('Lucía'))
    expect(decode('99-99', 'Lucía')).toEqual(fromName('Lucía'))
  })
})

describe('avatares por nombre', () => {
  it('siempre dan opciones válidas', () => {
    for (const n of ['Ana', 'Carlos', 'Lucía', 'Pepe el del bombo', 'Zoë', '', 'María José', 'X Æ A-12']) {
      const o = fromName(n)
      for (const k of KEYS) expect(o[k] >= 0 && o[k] < SIZES[k]).toBe(true)
    }
  })
})

describe('instrumento del avatar', () => {
  it('se adivina de sus instrumentos si no eliges uno, y los avatares antiguos siguen valiendo', () => {
    const o = decode('2-1-3-0-1-4-2', 'Ana')
    expect(o.instrument).toBe(0)
    expect(instrumentToDraw(o, 'Violonchelo, Piano')).toBe(3)
    expect(instrumentToDraw(o, 'Voz')).toBe(6)
    expect(instrumentToDraw(o, '')).toBe(1)
    expect(instrumentToDraw({ ...o, instrument: 7 }, 'Voz')).toBe(7)
    expect(decode(encode({ ...o, instrument: 8 }), 'Ana').instrument).toBe(8)
  })
})

describe('gastos fijos pendientes', () => {
  it('suma por mes los meses sin pagar, en orden', async () => {
    const { fixedLeft } = await import('./calc')
    const rec = [
      { id: 'r1', concept: 'bodas.net', amount: 105, start_month: '2026-11', months: 3, day: 1 },
      { id: 'r2', concept: 'Web', amount: 10, start_month: '2026-12', months: 1, day: 1 },
    ]
    const exp = [{ id: 'x', event_id: null, date: '2026-11-01', concept: 'bodas.net', amount: 105, econ_tx_id: null, recurring_id: 'r1' }]
    const left = fixedLeft(rec, exp)
    expect(left.map((l) => [l.month, l.amount])).toEqual([
      ['2026-12', 115],
      ['2027-01', 105],
    ])
  })
})
