import { describe, expect, it } from 'vitest'
import type { Position, Snapshot, WealthMove } from './types'
import { entityColor, entitySeries, investHistory, positionPerf, safeYields, transferEffect, wealthPerf } from './wealth'

const pos = (id: string, type: Position['type'], balance: number, updated_at: string, entity_id = 'tr'): Position => ({ id, entity_id, type, label: '', balance, notes: '', updated_at })
const snap = (position_id: string, date: string, balance: number): Snapshot => ({ id: position_id + date, position_id, date, balance })
const move = (m: Partial<WealthMove> & Pick<WealthMove, 'kind' | 'date' | 'amount'>): WealthMove => ({ id: Math.random().toString(), from_position_id: null, to_position_id: null, tx_id: null, notes: '', ...m })

// Ejemplo: compra 500 € de acciones en un bróker desde la cuenta corriente
const cc = pos('cc', 'current', 508, '2026-12-10')
const inv = pos('inv', 'investment', 2560, '2026-12-09')
const snaps = [snap('cc', '2026-11-01', 1000), snap('cc', '2026-12-02', 500), snap('cc', '2026-12-10', 508), snap('inv', '2026-11-01', 2000), snap('inv', '2026-12-02', 2500), snap('inv', '2026-12-09', 2560)]
const moves = [
  move({ kind: 'transfer', date: '2026-12-02', from_position_id: 'cc', to_position_id: 'inv', amount: 500 }),
  move({ kind: 'yield', date: '2026-12-10', from_position_id: 'inv', to_position_id: 'cc', amount: 8, notes: 'Dividendo' }),
]

describe('patrimonio con trazabilidad', () => {
  it('un traspaso no es beneficio; la subida y el dividendo sí', () => {
    const p = positionPerf(inv, snaps, moves)
    expect(p.contributed).toBe(2500)
    expect(p.value).toBe(2560)
    expect(p.gain).toBe(68)
    expect(p.yields).toBe(8)
    expect(p.revaluation).toBe(60)
    expect(p.pct).toBeCloseTo(68 / 2500)
    expect(p.hasOpening).toBe(false)
  })

  it('justo tras la compra el beneficio es 0', () => {
    expect(positionPerf(inv, snaps, moves, '2026-12-02').gain).toBe(0)
  })

  it('sin traspasos apuntados, lo que tenías al empezar es el primer saldo', () => {
    const p = positionPerf(inv, snaps.filter((s) => s.date < '2026-12-02'), [])
    expect(p.contributed).toBe(2000)
  })

  it('lo que tenías al empezar se puede corregir a mano', () => {
    const p = positionPerf(inv, snaps, [...moves, move({ kind: 'opening', date: '2026-11-01', to_position_id: 'inv', amount: 1800 })])
    expect(p.contributed).toBe(2300)
    expect(p.gain).toBe(268)
    expect(p.hasOpening).toBe(true)
  })

  it('un valor de prueba recalcula el beneficio', () => {
    expect(positionPerf(inv, snaps, moves, undefined, 2400).gain).toBe(-92)
  })

  it('resumen: intereses de cuentas seguras más beneficio de inversiones', () => {
    const ahorro = pos('ah', 'savings', 1003, '2026-12-01', 'mi')
    const all = [...moves, move({ kind: 'yield', date: '2026-12-01', from_position_id: 'ah', amount: 3 })]
    expect(safeYields(ahorro, all)).toBe(3)
    const w = wealthPerf([cc, inv, ahorro], snaps, all)
    expect(w).toMatchObject({ contributed: 2500, value: 2560, gain: 68, interest: 3, total: 71 })
  })

  it('evolución mensual de aportado frente a valor', () => {
    const h = investHistory([cc, inv], snaps, moves, '2026-12')
    expect(h).toEqual([
      { month: '2026-11', contributed: 2000, value: 2000, gain: 0 },
      { month: '2026-12', contributed: 2500, value: 2560, gain: 60 },
    ])
  })

  it('serie de una entidad y su color', () => {
    expect(entitySeries([cc, inv], snaps, 'tr', '2026-12', 3)).toEqual([
      { month: '2026-11', total: 3000 },
      { month: '2026-12', total: 3068 },
    ])
    expect(entityColor({ name: 'X', color: '#123456' })).toBe('#123456')
    expect(entityColor({ name: 'Trade Republic' })).toBe(entityColor({ name: 'Trade Republic' }))
  })

  it('mover dinero solo cambia saldos que no tienen una fecha posterior', () => {
    expect(transferEffect(cc, inv, 100, '2026-12-11')).toEqual({ from: 408, to: 2660 })
    expect(transferEffect(cc, inv, 100, '2026-12-09')).toEqual({ from: undefined, to: 2660 })
  })
})
