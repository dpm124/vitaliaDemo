import { describe, expect, it } from 'vitest'
import { crc32, header, jsonFile, loadEverything, pickModule, xlsxBytes, zip, type ModuleBackup } from './download'
import { economyBackup } from '../modules/economy/backup'
import { healthBackup } from '../modules/health/backup'
import { uniBackup } from '../modules/uni/backup'
import { eventsBackup } from '../modules/events/backup'
import { MOMENT_LABEL } from '../modules/events/tags'
import { exportData } from '../modules/economy/importExport'
import { exportHealth } from '../modules/health/importExport'
import { exportUni } from '../modules/uni/importExport'
import { parseBackup } from '../modules/economy/validate'
import { parseHealthBackup } from '../modules/health/validate'
import { parseUniBackup } from '../modules/uni/validate'

const text = (b: Uint8Array) => new TextDecoder().decode(b)

/** Lee un ZIP sin comprimir: nombre → contenido */
function unzip(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const out: Record<string, string> = {}
  for (let at = 0; v.getUint32(at, true) === 0x04034b50; ) {
    const size = v.getUint32(at + 18, true)
    const n = v.getUint16(at + 26, true)
    const name = text(b.slice(at + 30, at + 30 + n))
    const data = b.slice(at + 30 + n, at + 30 + n + size)
    expect(v.getUint32(at + 14, true)).toBe(crc32(data))
    out[name] = text(data)
    at += 30 + n + size
  }
  return out
}

const economy = {
  settings: { savings_mode: 'fixed', savings_value: 0, invest_mode: 'fixed', invest_value: 0, currency: 'EUR' },
  economies: [{ id: 'e1', name: 'Personal', color: '#6366f1', settlement: false, settlement_label: '', sort: 0 }],
  categories: [{ id: 'c1', name: 'Ocio', kind: 'expense', color: '#f97316', icon: '🎉', sort: 0, archived: false }],
  recurring: [],
  transactions: [
    { id: 't1', economy_id: 'e1', kind: 'expense', date: '2026-11-02', description: 'Cine & <palomitas>', category_id: 'c1', amount: 12.5, is_fixed: false, recurring_id: null },
    { id: 't2', economy_id: 'e1', kind: 'income', date: '2026-11-20', description: 'Nómina', category_id: null, amount: 1000, is_fixed: true, recurring_id: null },
  ],
  entities: [{ id: 'n1', name: 'Banco', notes: '', sort: 0 }],
  positions: [{ id: 'p1', entity_id: 'n1', type: 'savings', label: 'Ahorro', balance: 300, notes: '', updated_at: '2026-11-01' }],
  snapshots: [{ id: 's1', position_id: 'p1', date: '2026-11-01', balance: 300 }],
} as const

describe('zip y xlsx', () => {
  it('crc32 conocido', () => expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926))

  it('zip guarda los archivos tal cual', () => {
    const files = unzip(zip({ 'a.txt': 'hola', 'carpeta/ñ.txt': 'año' }))
    expect(files).toEqual({ 'a.txt': 'hola', 'carpeta/ñ.txt': 'año' })
  })

  it('xlsx con hojas, cabecera en negrita, números y textos escapados', () => {
    const f = unzip(xlsxBytes([{ name: 'Mov/imientos', columns: ['Fecha', 'Importe'], rows: [['a & <b>', 12.5], [true, null], [false, Number.NaN]] }, { name: 'Mov/imientos', columns: ['x'], rows: [] }]))
    expect(Object.keys(f)).toContain('xl/worksheets/sheet2.xml')
    expect(f['xl/workbook.xml']).toContain('name="Mov imientos"')
    expect(f['xl/workbook.xml']).toContain('name="Mov imientos 2"')
    const s = f['xl/worksheets/sheet1.xml']
    expect(s).toContain('<c r="A1" s="1" t="inlineStr">')
    expect(s).toContain('<c r="B2"><v>12.5</v></c>')
    expect(s).toContain('a &amp; &lt;b&gt;')
    expect(s).toContain('>Sí<')
    expect(s).toContain('>No<')
    expect(s).not.toContain('NaN')
  })

  it('xlsx sin hojas no se rompe', () => expect(unzip(xlsxBytes([]))['xl/worksheets/sheet1.xml']).toContain('Sin datos'))

  it('columnas más allá de la Z', () => {
    const cols = Array.from({ length: 28 }, (_, i) => `c${i}`)
    expect(unzip(xlsxBytes([{ name: 'a', columns: cols, rows: [] }]))['xl/worksheets/sheet1.xml']).toContain('r="AB1"')
  })
})

describe('copias', () => {
  it('cabecera con versión y fecha', () => {
    const h = header('uni')
    expect(h).toMatchObject({ app: 'econom', module: 'uni', version: 1 })
    expect(Date.parse(h.exported_at)).not.toBeNaN()
  })

  it('jsonFile', async () => {
    const f = jsonFile({ a: 1 }, 'x.json')
    expect(f.name).toBe('x.json')
    expect(JSON.parse(await f.text())).toEqual({ a: 1 })
  })

  it('pickModule saca la parte de un módulo de la copia completa', () => {
    const all = { ...header('all'), modules: { uni: { module: 'uni', subjects: [] } } }
    expect(pickModule(all, 'uni')).toEqual({ module: 'uni', subjects: [] })
    expect(() => pickModule(all, 'health')).toThrow(/no tiene datos/)
    expect(pickModule({ module: 'uni' }, 'uni')).toEqual({ module: 'uni' })
  })

  it('las copias de cada módulo se pueden volver a importar (y no en otro módulo)', () => {
    const e = exportData(economy as never)
    expect(parseBackup(JSON.parse(JSON.stringify(e))).transactions).toHaveLength(2)
    const h = exportHealth({ settings: { water_glass_ml: 600, water_goal: 5 }, exercises: [], sessions: [], sets: [], weights: [], daily: [] })
    expect(parseHealthBackup(h).exercises).toEqual([])
    expect(() => parseHealthBackup(e)).toThrow(/Salud/)
    expect(() => parseBackup(h)).toThrow(/Economía/)
    const u = exportUni({ settings: { pass_mark: 5 }, subjects: [], classes: [], tasks: [], grade_parts: [], plan: [] })
    expect(parseUniBackup(pickModule({ module: 'all', modules: { uni: u } }, 'uni')).subjects).toEqual([])
  })

  it('Descargar todo junta los módulos y avisa del que falla', async () => {
    const ok: ModuleBackup = { file: 'a', load: async () => ({ x: 1 }), sheets: () => [{ name: 'Hoja', columns: ['x'], rows: [[1]] }] }
    const bad: ModuleBackup = { file: 'b', load: () => Promise.reject(new Error('sin tabla')), sheets: () => [] }
    const r = await loadEverything([{ id: 'a', name: 'Uno', backup: ok }, { id: 'b', name: 'Dos', backup: bad }, { id: 'c', name: 'Tres' }])
    expect(r.all.module).toBe('all')
    expect(r.all.modules).toEqual({ a: { x: 1 } })
    expect(r.sheets.map((s) => s.name)).toEqual(['Uno · Hoja'])
    expect(r.failed).toEqual(['Dos'])
  })
})

describe('hojas legibles de cada módulo', () => {
  it('Economía: nombres en vez de ids, lo más reciente primero', () => {
    const sheets = economyBackup.sheets(economy as never)
    const by = (n: string) => sheets.find((s) => s.name === n)!
    const [mov, pat, hist] = [by('Movimientos'), by('Patrimonio'), by('Historial de saldos')]
    expect(mov.rows[0]).toEqual(['2026-11-20', 'Personal', 'Ingreso', '', 'Nómina', 1000, true, false, '', 0, ''])
    expect(economyBackup.sheets(economy as never).find((s) => s.name === 'Lo que me deben')?.rows).toEqual([])
    expect(mov.rows[1][3]).toBe('Ocio')
    expect(pat.rows[0]).toEqual(['Banco', 'Ahorro', 'Ahorro', 300, '2026-11-01', '', '', '', ''])
    expect(hist.rows[0]).toEqual(['2026-11-01', 'Banco', 'Ahorro', 300])
  })

  it('Salud', () => {
    const t = healthBackup.sheets({
      settings: { water_glass_ml: 600, water_goal: 5 },
      exercises: [{ id: 'x', name: 'Press banca', muscle: 'Pecho', mode: 'weight', step: 2.5, archived: false }],
      sessions: [{ id: 's', date: '2026-11-10', note: '' }],
      sets: [{ id: 'a', session_id: 's', exercise_id: 'x', position: 1, reps: 8, weight: 60, note: '' }],
      weights: [{ id: 'w', date: '2026-11-10', kg: 80, note: '' }],
      daily: [{ id: 'd', date: '2026-11-10', creatine: true, pill: true, insulin: false, water: 3 }],
    })
    expect(t[0].rows[0]).toEqual(['2026-11-10', 'Press banca', 'Pecho', 1, 8, 60, ''])
    expect(t[3].rows[0]).toEqual(['2026-11-10', true, false, true, 3])
    expect(t[4].rows[0][2]).toBe('Peso')
  })

  it('Uni', () => {
    const t = uniBackup.sheets({
      settings: { pass_mark: 5 },
      subjects: [{ id: 'm', name: 'Mates', color: '#000', archived: false }],
      classes: [{ id: 'c', subject_id: 'm', weekday: 2, start_time: '08:30:00', end_time: '10:00:00', kind: 'lab', room: 'A1' }],
      tasks: [{ id: 't', subject_id: null, due_date: '2026-12-01', kind: 'examen', category: '', title: 'Final', done: false, note: '' }],
      grade_parts: [{ id: 'g', subject_id: 'm', name: 'Examen', weight: 60, grade: null, position: 0 }],
      plan: [{ id: 'p', subject_id: 'm', date: '2026-11-30', text: 'Repasar', done: true }],
    })
    expect(t[0].rows[0]).toEqual(['2026-12-01', '', 'Examen', '', 'Final', false, ''])
    expect(t[1].rows[0]).toEqual(['Martes', '08:30', '10:00', 'Mates', 'Laboratorio', 'A1'])
    expect(t[2].rows[0]).toEqual(['Mates', 'Examen', 60, null])
  })

  it('Eventos: cobrado y pendiente por evento', () => {
    const t = eventsBackup.sheets({
      events: [{ id: 'e', name: 'Boda Ana', event_date: '2026-06-01', total: 1000, place: 'Finca', phone: '', requirements: '', note: '', econ_tx_id: null, econ_amount: null }],
      payments: [{ id: 'p', event_id: 'e', amount: 300, date: '2026-01-01', label: 'Señal', received: true }, { id: 'q', event_id: 'e', amount: 700, date: null, label: 'Resto', received: false }],
      musicians: [{ id: 'm', name: 'Luis', instruments: 'Violín', origin: '', phone: '', note: '', avatar: '' }],
      event_musicians: [{ id: 'l', event_id: 'e', musician_id: 'm', fee: 150, paid_out: false }],
      expenses: [{ id: 'x', event_id: null, date: '2026-02-01', concept: 'bodas.net', amount: 30, econ_tx_id: null, recurring_id: null }],
      recurring: [],
      documents: [{ id: 'd', event_id: 'e', kind: 'receipt', number: '2026-001', title: 'Señal', data: { client: 'Ana', amount: 300, pending: 700, payDate: '2026-01-01' } as never, updated_at: '2026-01-02T10:00:00Z' }],
      tags: [{ id: 'tg', name: 'Boda', color: '#f00' }],
      event_tags: [{ id: 'et', event_id: 'e', tag_id: 'tg' }],
      songs: [{ id: 'so', title: 'Canon', author: 'Pachelbel', moment: 'entrada', note: '', folder_id: 'f' }],
      song_folders: [{ id: 'f', name: 'Clásica', color: '#000' }],
      event_songs: [{ id: 'es', event_id: 'e', song_id: 'so', moment: 'entrada', position: 1 }],
      profile: { id: 'pr', issuer_name: 'Alex', issuer_id: '', city: 'Madrid', pay_info: 'Bizum', logo: 'data:image/png;base64,xx', signature: '' },
    })
    expect(t[5].rows[0]).toEqual(['Boda', 1])
    expect(t[6].rows[0].slice(0, 4)).toEqual(['Canon', 'Pachelbel', 'Clásica', MOMENT_LABEL.entrada])
    expect(t[7].rows[0]).toEqual(['Clásica', 1])
    expect(t[8].rows[0]).toEqual(['2026-06-01', 'Boda Ana', MOMENT_LABEL.entrada, 1, 'Canon', 'Pachelbel'])
    expect(t[9].rows[0].slice(0, 9)).toEqual(['2026-001', 'Justificante de pago', 'Señal', 'Boda Ana', 'Ana', 300, 700, '2026-01-01', '2026-01-02'])
    expect(t[10].rows[0]).toEqual(['Alex', '', 'Madrid', 'Bizum', true, false])
    expect(t[0].rows[0]).toEqual(['2026-06-01', 'Boda Ana', 'Finca', '', 1000, 300, 700, 'Boda', '', ''])
    expect(t[1].rows.map((r) => r[0])).toEqual(['2026-01-01', null])
    expect(t[2].rows[0]).toEqual(['Boda Ana', 'Luis', 150, false])
    expect(t[4].rows[0][1]).toBe('General')
    expect(t.map((x) => x.name)).toContain('Gastos fijos')
  })
})
