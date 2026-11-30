import { describe, expect, it } from 'vitest'
import { daysBetween, loadSeed, shiftValue } from './demo'

describe('datos de la demo', () => {
  it('cuenta los días entre dos fechas', () => {
    expect(daysBetween('2026-11-30', '2026-12-02')).toBe(2)
    expect(daysBetween('2026-11-30', '2026-11-01')).toBe(-29)
    expect(daysBetween('no', '2026-11-01')).toBe(0)
  })

  it('mueve fechas, fechas con hora y meses; el resto lo deja igual', () => {
    expect(shiftValue('2026-11-30', 3, 1)).toBe('2026-12-03')
    expect(shiftValue('2026-11-30T10:00:00Z', 1, 0)).toBe('2026-12-01T10:00:00Z')
    expect(shiftValue('2026-12', 0, 1)).toBe('2027-01')
    expect(shiftValue('2026-01', 0, -1)).toBe('2025-12')
    expect(shiftValue('2026-001', 5, 5)).toBe('2026-001')
    expect(shiftValue('Compra semanal', 5, 5)).toBe('Compra semanal')
  })

  it('carga las tablas con las fechas movidas a hoy', () => {
    const seed = { anchor: '2026-11-30', tables: { econ_transactions: [{ id: 'a', date: '2026-11-29', amount: 5, month: '2026-11', x: null }], econ_settings: { currency: 'EUR' } } }
    const m = loadSeed(seed, '2027-01-02')
    expect(JSON.parse(m.get('econ_transactions')!)).toEqual([{ id: 'a', date: '2027-01-01', amount: 5, month: '2027-01', x: null }])
    expect(JSON.parse(m.get('econ_settings')!)).toEqual({ currency: 'EUR' })
  })

  it('si el archivo no vale, la demo empieza vacía', () => {
    expect(loadSeed(null, '2026-11-30').size).toBe(0)
    expect(loadSeed({ anchor: 'ayer', tables: {} }, '2026-11-30').size).toBe(0)
    expect(loadSeed({ anchor: '2026-11-30' }, '2026-11-30').size).toBe(0)
  })
})
