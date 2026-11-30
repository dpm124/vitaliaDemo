import { describe, expect, it } from 'vitest'
import {
  addDays,
  better,
  dayLabel,
  exerciseOrder,
  history,
  inMonth,
  isRecord,
  liters,
  metric,
  moveSets,
  muscles,
  num,
  previousEntry,
  recentExercises,
  recentRoutines,
  setsBefore,
  setText,
  stepValue,
  suggest,
  summarize,
  topSet,
  unit,
} from './calc'
import { parseHealthBackup } from './validate'
import { appsScript, newToken, sha256Hex } from './sync'
import type { Exercise, Session, WorkSet } from './types'

const ex = (id: string, mode: Exercise['mode'] = 'weight', muscle = 'Brazo', archived = false): Exercise => ({ id, name: id, muscle, mode, step: 2, archived })
const ses = (id: string, date: string, note = ''): Session => ({ id, date, note })
let n = 0
const set = (session_id: string, exercise_id: string, position: number, reps: number, weight: number | null, created_at?: string): WorkSet => ({
  id: `w${++n}`,
  session_id,
  exercise_id,
  position,
  reps,
  weight,
  note: '',
  created_at,
})

const sessions = [ses('s1', '2026-10-05'), ses('s2', '2026-10-15'), ses('s3', '2026-11-02')]
const sets = [
  set('s1', 'curl', 1, 12, 8),
  set('s1', 'curl', 2, 12, 10),
  set('s1', 'curl', 3, 6, 12),
  set('s2', 'curl', 1, 12, 8),
  set('s2', 'curl', 2, 12, 10),
  set('s2', 'curl', 3, 8, 12),
  set('s3', 'curl', 1, 12, 10),
  set('s3', 'curl', 2, 12, 12),
  set('s3', 'curl', 3, 12, 12),
  set('s2', 'dom', 1, 12, 50),
  set('s3', 'dom', 1, 2, 0),
]

describe('salud: comparar series', () => {
  it('con peso gana más peso y, a igual peso, más repeticiones', () => {
    expect(better('weight', { reps: 6, weight: 12 }, { reps: 12, weight: 10 })).toBe(true)
    expect(better('weight', { reps: 12, weight: 12 }, { reps: 8, weight: 12 })).toBe(true)
    expect(better('weight', { reps: 8, weight: 12 }, { reps: 8, weight: 12 })).toBe(false)
  })
  it('en la máquina asistida gana menos ayuda', () => {
    expect(better('assisted', { reps: 2, weight: 0 }, { reps: 12, weight: 50 })).toBe(true)
    expect(better('assisted', { reps: 12, weight: 50 }, { reps: 4, weight: 40 })).toBe(false)
    expect(better('assisted', { reps: 10, weight: 40 }, { reps: 4, weight: 40 })).toBe(true)
  })
  it('solo repeticiones y series sin hacer', () => {
    expect(better('reps', { reps: 15, weight: null }, { reps: 12, weight: null })).toBe(true)
    expect(better('weight', { reps: 0, weight: 100 }, { reps: 1, weight: 5 })).toBe(false)
    expect(better('weight', { reps: 3, weight: 5 }, { reps: 0, weight: 100 })).toBe(true)
  })
  it('mejor serie, métrica y texto', () => {
    expect(topSet('weight', [])).toBeNull()
    expect(topSet('weight', sets.slice(0, 3))?.weight).toBe(12)
    expect(metric('reps', { reps: 9, weight: null })).toBe(9)
    expect(metric('weight', { reps: 9, weight: null })).toBe(0)
    expect(setText('weight', { reps: 12, weight: 12.5 })).toBe('12 × 12,5 kg')
    expect(setText('assisted', { reps: 4, weight: 40 })).toBe('4 × ayuda 40 kg')
    expect(setText('assisted', { reps: 2, weight: 0 })).toBe('2 × sin ayuda')
    expect(setText('reps', { reps: 20, weight: null })).toBe('20 reps')
    expect(unit('reps')).toBe('reps')
    expect(unit('assisted')).toBe('kg')
  })
})

describe('salud: progresión', () => {
  it('historial por ejercicio, ordenado y con la mejor serie de cada día', () => {
    const h = history('curl', 'weight', sessions, sets)
    expect(h.map((e) => e.date)).toEqual(['2026-10-05', '2026-10-15', '2026-11-02'])
    expect(h[1].top.reps).toBe(8)
    expect(h[2].sets.map((s) => s.position)).toEqual([1, 2, 3])
    // series de un entreno que ya no existe no cuentan
    expect(history('curl', 'weight', sessions.slice(0, 1), sets)).toHaveLength(1)
  })
  it('resumen: primero, último, récord y cambio (positivo = mejora)', () => {
    const s = summarize(history('curl', 'weight', sessions, sets), 'weight')!
    expect(s).toMatchObject({ first: 12, last: 12, best: 12, bestDate: '2026-11-02', change: 0, count: 3, lastDate: '2026-11-02' })
    const d = summarize(history('dom', 'assisted', sessions, sets), 'assisted')!
    expect(d).toMatchObject({ first: 50, last: 0, best: 0, change: 50 })
    expect(summarize([], 'weight')).toBeNull()
  })
  it('récord solo si supera todo lo anterior', () => {
    const before = setsBefore('curl', '2026-11-02', sessions, sets)
    expect(before).toHaveLength(6)
    expect(isRecord('weight', { reps: 12, weight: 12 }, before)).toBe(true)
    expect(isRecord('weight', { reps: 8, weight: 12 }, before)).toBe(false)
    expect(isRecord('weight', { reps: 12, weight: 12 }, [])).toBe(false)
    expect(isRecord('weight', { reps: 0, weight: 50 }, before)).toBe(false)
  })
  it('último día anterior a una fecha', () => {
    expect(previousEntry('curl', 'weight', '2026-11-02', sessions, sets)?.date).toBe('2026-10-15')
    expect(previousEntry('curl', 'weight', '2026-10-05', sessions, sets)).toBeNull()
  })
})

describe('salud: apuntar con un toque', () => {
  it('propone la misma serie que el último día', () => {
    expect(suggest(ex('curl'), '2026-11-10', sessions, sets)).toEqual({ reps: 12, weight: 10 })
    const today = [...sessions, ses('s4', '2026-11-10')]
    const done = [...sets, set('s4', 'curl', 1, 12, 12)]
    expect(suggest(ex('curl'), '2026-11-10', today, done)).toEqual({ reps: 12, weight: 12 })
  })
  it('si hoy hay más series que el último día, repite la última de hoy', () => {
    const today = [...sessions, ses('s4', '2026-11-10')]
    const done = [...sets, set('s4', 'curl', 1, 12, 10), set('s4', 'curl', 2, 12, 12), set('s4', 'curl', 3, 10, 14)]
    expect(suggest(ex('curl'), '2026-11-10', today, done)).toEqual({ reps: 10, weight: 14 })
  })
  it('ejercicio nuevo o de solo repeticiones', () => {
    expect(suggest(ex('nuevo'), '2026-11-10', sessions, sets)).toEqual({ reps: 12, weight: 0 })
    expect(suggest(ex('nuevo', 'reps'), '2026-11-10', sessions, sets)).toEqual({ reps: 12, weight: null })
  })
  it('botones − / + sin bajar de 0 ni decimales raros', () => {
    expect(stepValue(10, 2.5, 1)).toBe(12.5)
    expect(stepValue(0.1 + 0.2, 0.1, 1)).toBe(0.4)
    expect(stepValue(1, 2.5, -1)).toBe(0)
  })
  it('ejercicios recientes primero; archivados fuera', () => {
    const list = recentExercises([ex('b'), ex('curl'), ex('dom'), ex('a'), ex('old', 'weight', 'Pecho', true)], sessions, sets)
    expect(list.map((e) => e.id)).toEqual(['curl', 'dom', 'a', 'b'])
    expect(muscles([ex('x', 'weight', 'Pierna'), ex('y', 'weight', 'Brazo'), ex('z', 'weight', 'Pierna'), ex('q', 'weight', 'Pecho', true)])).toEqual(['Brazo', 'Pierna'])
  })
  it('entrenos para repetir: los más recientes, sin repetir la misma rutina', () => {
    const r = recentRoutines(sessions, sets, '2026-11-10')
    expect(r.map((x) => x.session.id)).toEqual(['s3', 's1'])
    expect(r[0].exerciseIds).toEqual(['curl', 'dom'])
    expect(recentRoutines(sessions, sets, '2026-11-10', 1)).toHaveLength(1)
  })
  it('orden de los ejercicios de un día: como se empezaron', () => {
    const day = [set('x', 'b', 1, 1, 1, '2026-11-10T10:05'), set('x', 'a', 1, 1, 1, '2026-11-10T10:00'), set('x', 'b', 2, 1, 1, '2026-11-10T10:06')]
    expect(exerciseOrder(day)).toEqual(['a', 'b'])
  })
})

describe('salud: corregir un ejercicio mal apuntado', () => {
  const wrong = [set('s9', 'press', 2, 10, 20), set('s9', 'press', 1, 12, 15)]
  it('las series pasan detrás de las que ya tenía el otro ejercicio, en orden', () => {
    const already = [set('s9', 'banca', 1, 10, 30), set('s9', 'banca', 2, 8, 32.5)]
    expect(moveSets(wrong, 'weight', already)).toEqual([
      { id: wrong[1].id, position: 3, weight: 15 },
      { id: wrong[0].id, position: 4, weight: 20 },
    ])
  })
  it('sin series en el otro ejercicio empiezan en la 1; si es solo de repeticiones pierden el peso', () => {
    expect(moveSets(wrong, 'reps', []).map((m) => [m.position, m.weight])).toEqual([[1, null], [2, null]])
    expect(moveSets([set('s9', 'flex', 1, 20, null)], 'assisted', [])[0].weight).toBe(0)
  })
})

describe('salud: formato y fechas', () => {
  it('números, litros y días', () => {
    expect(num(85.9)).toBe('85,9')
    expect(num(12)).toBe('12')
    expect(liters(5, 600)).toBe(3)
    expect(liters(4, 600)).toBe(2.4)
    expect(dayLabel('2026-11-15')).toBe('dom 15/11')
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(inMonth(['2026-10-31', '2026-11-01'], '2026-11')).toEqual(['2026-11-01'])
  })
})

describe('salud: importar', () => {
  const ok = {
    app: 'econom',
    module: 'health',
    version: 1,
    settings: { water_glass_ml: 600, water_goal: 5 },
    exercises: [
      { id: 'x1', name: 'Curl bíceps', muscle: 'Brazo', mode: 'weight', step: 2 },
      { id: 'x2', name: 'Dominadas', muscle: 'Espalda', mode: 'assisted', step: 10 },
      { id: 'x3', name: 'Plancha', muscle: 'Core', mode: 'reps' },
    ],
    sessions: [{ id: 's1', date: '2026-10-05', note: '' }],
    sets: [
      { id: 'r1', session_id: 's1', exercise_id: 'x1', position: 1, reps: 12, weight: '8,5', note: '' },
      { id: 'r2', session_id: 's1', exercise_id: 'x3', position: 1, reps: 30, weight: 5 },
    ],
    weights: [{ id: 'w1', date: '2026-10-18', kg: 85.9, note: 'Con ropa' }],
    daily: [{ id: 'd1', date: '2026-10-01', creatine: true, pill: true, water: 4 }],
  }
  it('acepta un archivo correcto y limpia valores', () => {
    const b = parseHealthBackup(ok)
    expect(b.exercises).toHaveLength(3)
    expect(b.exercises[2].step).toBe(2.5)
    expect(b.sets[0].weight).toBe(8.5)
    expect(b.sets[1].weight).toBeNull() // solo repeticiones: sin peso
    expect(b.settings).toEqual({ water_glass_ml: 600, water_goal: 5 })
    expect(b.daily[0]).toMatchObject({ creatine: true, pill: true, insulin: false, water: 4 })
    expect(parseHealthBackup({}).sets).toEqual([])
  })
  it('rechaza archivos manipulados o de otro módulo', () => {
    const bad = (patch: object) => () => parseHealthBackup({ ...ok, ...patch })
    expect(bad({ module: 'economy' })).toThrow(/no es del módulo Salud/)
    expect(() => parseHealthBackup([])).toThrow(/Archivo no válido/)
    expect(bad({ exercises: [...ok.exercises, { id: 'x9', name: 'curl BÍCEPS' }] })).toThrow(/repetido/)
    expect(bad({ exercises: [{ id: 'x1', name: 'A', mode: 'magia' }] })).toThrow(/tipo no válido/)
    expect(bad({ exercises: [{ id: 'x1', name: '' }] })).toThrow(/vacío/)
    expect(bad({ exercises: [{ id: 'x1', name: 'x'.repeat(61) }] })).toThrow(/máximo 60/)
    expect(bad({ sessions: [{ id: 's1', date: '2026-13-01' }] })).toThrow(/fecha no válida/)
    expect(bad({ sessions: [{ id: 's1', date: '2026-10-05' }, { id: 's2', date: '2026-10-05' }] })).toThrow(/repetido/)
    expect(bad({ sets: [{ ...ok.sets[0], reps: -1 }] })).toThrow(/fuera de rango/)
    expect(bad({ sets: [{ ...ok.sets[0], reps: 1.5 }] })).toThrow(/entero/)
    expect(bad({ sets: [{ ...ok.sets[0], weight: 'mucho' }] })).toThrow(/número/)
    expect(bad({ sets: [{ ...ok.sets[0], exercise_id: 'otro' }] })).toThrow(/ejercicio no está/)
    expect(bad({ sets: [{ ...ok.sets[0], session_id: 'otro' }] })).toThrow(/entreno no está/)
    expect(bad({ sets: 'nada' })).toThrow(/lista/)
    expect(bad({ sets: [{ ...ok.sets[0], id: {} }] })).toThrow(/identificador/)
    expect(bad({ weights: [{ date: '2026-10-18', kg: 5 }] })).toThrow(/fuera de rango/)
    expect(bad({ daily: [{ date: '2026-10-01', water: 51 }] })).toThrow(/fuera de rango/)
    expect(bad({ settings: { water_glass_ml: 10 } })).toThrow(/vaso/)
    expect(bad({ sessions: [{ id: 's1', date: '2026-10-05', note: 5 }] })).toThrow(/texto/)
    expect(bad({ exercises: ['x'] })).toThrow(/formato/)
  })
})

describe('salud: copia en Google Sheets', () => {
  it('la clave es aleatoria, larga y sin caracteres raros', () => {
    const a = newToken()
    const b = newToken()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/) // 256 bits; la base de datos admite de 40 a 100 caracteres
  })
  it('la huella es SHA-256 en hexadecimal, igual que en la base de datos', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
  it('el script lleva la dirección y la clave pública, nunca la clave personal', () => {
    const code = appsScript({ url: (fn) => `https://x.supabase.co/rest/v1/rpc/${fn}`, headers: { apikey: 'sb_publishable_demo' } })
    expect(code).toContain('"https://x.supabase.co/rest/v1/rpc/health_export"')
    expect(code).toContain('{"apikey":"sb_publishable_demo"}')
    expect(code).toContain('getUserProperties')
    expect(code).not.toMatch(/ECONOM_CLAVE', '[A-Za-z0-9_-]{40,}/)
  })
})
