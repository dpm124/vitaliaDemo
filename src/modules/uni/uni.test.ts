import { describe, expect, it } from 'vitest'
import { addDays, classesOn, shortName, daysBetween, gradeSummary, isOpen, monthGrid, pending, scheduleDays, timeSlots, upcomingExams, urgency, weekday } from './calc'
import { parseUniBackup } from './validate'
import type { ClassSlot, GradePart, Task } from './types'

const task = (id: string, due_date: string, kind: Task['kind'] = 'entrega', done = false): Task => ({ id, subject_id: 's', due_date, kind, category: '', title: id, done, note: '' })
const part = (weight: number, grade: number | null): GradePart => ({ id: String(Math.random()), subject_id: 's', name: 'x', weight, grade, position: 1 })
const cls = (weekday: number, start_time: string, end_time: string): ClassSlot => ({ id: `${weekday}${start_time}`, subject_id: 's', weekday, start_time, end_time, kind: 'teoria', room: '' })

describe('fechas', () => {
  it('cuenta días y semanas', () => {
    expect(daysBetween('2026-11-25', '2026-12-09')).toBe(14)
    expect(daysBetween('2026-11-25', '2026-11-20')).toBe(-5)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(weekday('2026-11-25')).toBe(3) // miércoles
    expect(weekday('2026-11-29')).toBe(7)
  })
  it('la cuadrícula del mes empieza en lunes y acaba en domingo', () => {
    const g = monthGrid('2026-12')
    expect(weekday(g[0])).toBe(1)
    expect(weekday(g.at(-1)!)).toBe(7)
    expect(g).toContain('2026-12-01')
    expect(g).toContain('2026-12-31')
  })
  it('urgencia', () => {
    expect(urgency(-1)).toBe('late')
    expect(urgency(3)).toBe('urgent')
    expect(urgency(10)).toBe('soon')
    expect(urgency(30)).toBe('later')
  })
})

describe('pendientes', () => {
  const today = '2026-11-25'
  it('una entrega atrasada sigue pendiente; un examen pasado no', () => {
    expect(isOpen(task('a', '2026-11-01'), today)).toBe(true)
    expect(isOpen(task('b', '2026-11-01', 'examen'), today)).toBe(false)
    expect(isOpen(task('c', '2026-12-01', 'entrega', true), today)).toBe(false)
  })
  it('ordena por fecha y lista exámenes futuros', () => {
    const ts = [task('x', '2026-12-17', 'examen'), task('y', '2026-11-09'), task('z', '2026-12-04'), task('w', '2026-11-12', 'examen')]
    expect(pending(ts, today).map((t) => t.id)).toEqual(['y', 'z', 'x'])
    expect(upcomingExams(ts, today).map((t) => t.id)).toEqual(['x'])
  })
})

describe('horario', () => {
  const cs = [cls(1, '11:30', '13:00'), cls(1, '10:00', '11:30'), cls(3, '10:00:00', '11:30:00')]
  it('ordena las clases del día y junta franjas iguales aunque vengan con segundos', () => {
    expect(classesOn(cs, 1).map((c) => c.start_time)).toEqual(['10:00', '11:30'])
    expect(timeSlots(cs)).toEqual([
      { start: '10:00', end: '11:30' },
      { start: '11:30', end: '13:00' },
    ])
  })
  it('sábado solo si hay clase', () => {
    expect(scheduleDays(cs)).toEqual([1, 2, 3, 4, 5])
    expect(scheduleDays([...cs, cls(6, '09:00', '10:00')])).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('notas', () => {
  it('sin notas: necesitas el aprobado de media', () => {
    const g = gradeSummary([part(60, null), part(40, null)], 5)
    expect(g.needed).toBe(5)
    expect(g.average).toBeNull()
  })
  it('lab 8 (40 %): necesitas 3 en el examen (60 %)', () => {
    const g = gradeSummary([part(60, null), part(40, 8)], 5)
    expect(g.earned).toBe(3.2)
    expect(g.needed).toBe(3)
    expect(g.passed).toBe(false)
  })
  it('aprobado asegurado e imposible', () => {
    expect(gradeSummary([part(70, 8), part(30, null)], 5).passed).toBe(true)
    expect(gradeSummary([part(70, 1), part(30, null)], 5).impossible).toBe(true)
  })
  it('todo evaluado: nota final', () => {
    const g = gradeSummary([part(50, 6), part(50, 7)], 5)
    expect(g.needed).toBeNull()
    expect(g.earned).toBe(6.5)
  })
})

describe('importación', () => {
  it('rechaza archivos de otro módulo o con asignaturas que no existen', () => {
    expect(() => parseUniBackup({ module: 'health' })).toThrow(/Uni/)
    expect(() => parseUniBackup({ subjects: [], tasks: [{ subject_id: 'nope', due_date: '2026-12-01', title: 'x' }] })).toThrow(/asignatura/)
    expect(() => parseUniBackup({ subjects: [{ id: 'a', name: 'A' }], classes: [{ subject_id: 'a', weekday: 1, start_time: '10:00', end_time: '09:00' }] })).toThrow(/fin/)
  })
  it('acepta notas vacías y con coma', () => {
    const b = parseUniBackup({ subjects: [{ id: 'a', name: 'A', color: '#112233' }], grade_parts: [{ subject_id: 'a', name: 'Examen', weight: '60', grade: '7,5' }, { subject_id: 'a', name: 'Lab', weight: 40, grade: null }] })
    expect(b.grade_parts.map((g) => g.grade)).toEqual([7.5, null])
  })
})

describe('nombre corto', () => {
  it('abrevia para el horario', () => {
    expect(shortName('Calidad')).toBe('Calidad')
    expect(shortName('Seguridad')).toBe('Segur.')
    expect(shortName('Sistemas Inteligentes')).toBe('Sist. Int.')
    expect(shortName('Gestión de proyectos')).toBe('Gest. Pro.')
  })
})
