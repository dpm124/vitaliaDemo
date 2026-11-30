import { describe, expect, it } from 'vitest'
import { dataFromEvent, emptyData, euros, fileName, introText, longDate, nextNumber, payRows } from './docs'
import type { EventItem, Payment } from './types'

const ev: EventItem = { id: 'e', name: 'Boda Ana y Luis', event_date: '2027-06-05', total: 320, place: 'Iglesia (Toledo)', phone: '', requirements: 'Llevar sonido', note: '', econ_tx_id: null, econ_amount: null }
const pay = (amount: number, date: string, received = true): Payment => ({ id: date, event_id: 'e', amount, date, label: '', received })

describe('documentos', () => {
  it('formatea euros y fechas como en los justificantes', () => {
    expect(euros(1250)).toBe('1.250 €')
    expect(euros(99.5)).toBe('99,50 €')
    expect(longDate('2026-11-24')).toBe('24 de noviembre de 2026')
  })
  it('numera por año, sin repetir', () => {
    expect(nextNumber([], '2026')).toBe('2026-001')
    expect(nextNumber([{ number: '2026-007' }, { number: '2025-020' }, { number: 'x' }], '2026')).toBe('2026-008')
  })
  it('el justificante sale relleno con el último cobro y lo que falta', () => {
    const d = dataFromEvent('receipt', ev, [pay(100, '2026-10-01'), pay(50, '2026-11-01'), pay(70, '2026-12-01', false)], null, '2026-11-26')
    expect(d.client).toBe('Ana y Luis')
    expect(d.amount).toBe(50)
    expect(d.pending).toBe(170)
    expect(d.payDate).toBe('2026-11-01')
    expect(d.eventDate).toBe('05/06/2027')
    expect(d.extra).toBe('Llevar sonido')
  })
  it('la petición de señal propone un 30 % si no ha pagado nada', () => {
    const d = dataFromEvent('deposit', ev, [], null, '2026-11-26')
    expect(d.amount).toBe(96)
    expect(d.pending).toBe(224)
    expect(d.payDate).toBe('2026-12-03')
  })
  it('recuerda la última forma de pago', () => {
    const d = emptyData('deposit', '2026-11-26', null, { ...emptyData('receipt', '2026-11-01', null), method: 'Transferencia', payInfo: 'ES00 1234' })
    expect(d.method).toBe('Transferencia')
    expect(payRows('deposit', d).find(([k]) => k === 'Cómo pagar')?.[1]).toBe('Transferencia · ES00 1234')
  })
  it('textos y nombre de archivo', () => {
    const d = { ...emptyData('receipt', '2026-11-26', null), client: 'María José', amount: 100 }
    expect(introText('receipt', d, { id: 'p', issuer_name: 'Laura', issuer_id: '1X', city: '', pay_info: '', logo: '', signature: '' })).toContain('Laura, con DNI/NIE 1X, declara haber recibido de D./D.ª María José')
    expect(fileName('receipt', d, '2026-001')).toBe('Justificante pago Maria Jose 2026-001.pdf')
  })
})
