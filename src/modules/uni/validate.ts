import type { ClassKind, ClassSlot, GradePart, PlanItem, Settings, Subject, Task, TaskKind } from './types'

/**
 * Valida un archivo de importación del módulo Uni antes de tocar la base de datos.
 * Los límites son los mismos que impone la base de datos (supabase/uni.sql): un archivo
 * malformado o manipulado se rechaza entero con un mensaje claro en vez de a medias.
 */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024
const MAX_ROWS = 20_000
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/
const COLOR = /^#[0-9a-fA-F]{6}$/

export interface UniBackup {
  settings?: Settings
  subjects: Subject[]
  classes: ClassSlot[]
  tasks: Task[]
  grade_parts: GradePart[]
  plan: PlanItem[]
}

class Invalid extends Error {}
const fail = (msg: string): never => {
  throw new Invalid(msg)
}

function str(v: unknown, field: string, max: number, min = 0): string {
  if (v == null) v = ''
  if (typeof v !== 'string') fail(`${field}: debe ser texto`)
  const s = (v as string).trim()
  if (s.length < min) fail(`${field}: no puede estar vacío`)
  if (s.length > max) fail(`${field}: máximo ${max} caracteres`)
  return s
}
function num(v: unknown, field: string, min: number, max: number): number {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v
  if (typeof n !== 'number' || !Number.isFinite(n)) fail(`${field}: debe ser un número`)
  if ((n as number) < min || (n as number) > max) fail(`${field}: fuera de rango`)
  return Math.round((n as number) * 100) / 100
}
function int(v: unknown, field: string, min: number, max: number): number {
  const n = num(v, field, min, max)
  if (!Number.isInteger(n)) fail(`${field}: debe ser un número entero`)
  return n
}
function id(v: unknown, field: string): string {
  if (typeof v !== 'string' && typeof v !== 'number') fail(`${field}: falta el identificador`)
  const s = String(v)
  if (!s || s.length > 64) fail(`${field}: identificador no válido`)
  return s
}
function list(v: unknown, field: string): unknown[] {
  if (v == null) return []
  if (!Array.isArray(v)) fail(`${field}: debe ser una lista`)
  if ((v as unknown[]).length > MAX_ROWS) fail(`${field}: demasiadas filas`)
  return v as unknown[]
}
function obj(v: unknown, field: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(`${field}: formato no válido`)
  return v as Record<string, unknown>
}
function date(v: unknown, f: string) {
  if (typeof v !== 'string' || !DATE.test(v) || v < '2000-01-01' || v > '2100-12-31') fail(`${f}: fecha no válida (AAAA-MM-DD)`)
  return v as string
}
function time(v: unknown, f: string) {
  if (typeof v !== 'string' || !TIME.test(v)) fail(`${f}: hora no válida (HH:MM)`)
  return (v as string).slice(0, 5)
}
function oneOf<T extends string>(v: unknown, f: string, opts: readonly T[], def: T): T {
  if (v == null) return def
  if (!opts.includes(v as T)) fail(`${f}: valor no válido`)
  return v as T
}
const bool = (v: unknown) => v === true

export function parseUniBackup(raw: unknown): UniBackup {
  try {
    const b = obj(raw, 'archivo')
    if (b.module != null && b.module !== 'uni') fail('este archivo no es del módulo Uni')
    const subjects = list(b.subjects, 'asignaturas').map((x, i) => {
      const s = obj(x, `asignatura ${i + 1}`)
      const color = s.color == null ? '#4f46e5' : str(s.color, `asignatura ${i + 1} color`, 7)
      if (!COLOR.test(color)) fail(`asignatura ${i + 1}: color no válido`)
      return { id: id(s.id, `asignatura ${i + 1}`), name: str(s.name, `asignatura ${i + 1} nombre`, 60, 1), color, archived: bool(s.archived) }
    })
    const names = new Set<string>()
    for (const s of subjects) {
      const k = s.name.toLowerCase()
      if (names.has(k)) fail(`asignatura repetida: ${s.name}`)
      names.add(k)
    }
    const ids = new Set(subjects.map((s) => s.id))
    const ref = (v: unknown, f: string, optional: boolean): string | null => {
      if (v == null || v === '') {
        if (!optional) fail(`${f}: falta la asignatura`)
        return null
      }
      const s = id(v, f)
      if (!ids.has(s)) fail(`${f}: la asignatura no está en el archivo`)
      return s
    }
    const classes = list(b.classes, 'horario').map((x, i) => {
      const c = obj(x, `clase ${i + 1}`)
      const f = `clase ${i + 1}`
      const start_time = time(c.start_time, `${f} inicio`)
      const end_time = time(c.end_time, `${f} fin`)
      if (end_time <= start_time) fail(`${f}: la hora de fin debe ser posterior a la de inicio`)
      return {
        id: id(c.id ?? `c${i}`, f),
        subject_id: ref(c.subject_id, f, false) as string,
        weekday: int(c.weekday, `${f} día`, 1, 7),
        start_time,
        end_time,
        kind: oneOf<ClassKind>(c.kind, `${f} tipo`, ['teoria', 'lab'], 'teoria'),
        room: str(c.room, `${f} aula`, 40),
      }
    })
    const tasks = list(b.tasks, 'entregas').map((x, i) => {
      const t = obj(x, `entrega ${i + 1}`)
      const f = `entrega ${i + 1}`
      return {
        id: id(t.id ?? `t${i}`, f),
        subject_id: ref(t.subject_id, f, true),
        due_date: date(t.due_date, `${f} fecha`),
        kind: oneOf<TaskKind>(t.kind, `${f} tipo`, ['entrega', 'examen'], 'entrega'),
        category: str(t.category, `${f} etiqueta`, 30),
        title: str(t.title, `${f} título`, 120, 1),
        done: bool(t.done),
        note: str(t.note, `${f} nota`, 500),
      }
    })
    const grade_parts = list(b.grade_parts, 'ponderaciones').map((x, i) => {
      const g = obj(x, `ponderación ${i + 1}`)
      const f = `ponderación ${i + 1}`
      const weight = num(g.weight, `${f} peso`, 0, 100)
      if (weight <= 0) fail(`${f}: el peso debe ser mayor que 0`)
      return {
        id: id(g.id ?? `g${i}`, f),
        subject_id: ref(g.subject_id, f, false) as string,
        name: str(g.name, `${f} nombre`, 40, 1),
        weight,
        grade: g.grade == null || g.grade === '' ? null : num(g.grade, `${f} nota`, 0, 10),
        position: g.position == null ? i + 1 : int(g.position, `${f} orden`, 1, 100),
      }
    })
    const plan = list(b.plan, 'plan').map((x, i) => {
      const p = obj(x, `plan ${i + 1}`)
      const f = `plan ${i + 1}`
      return { id: id(p.id ?? `p${i}`, f), subject_id: ref(p.subject_id, f, true), date: date(p.date, `${f} fecha`), text: str(p.text, `${f} texto`, 120, 1), done: bool(p.done) }
    })
    let settings: Settings | undefined
    if (b.settings != null) settings = { pass_mark: num(obj(b.settings, 'ajustes').pass_mark ?? 5, 'nota para aprobar', 0, 10) }
    return { settings, subjects, classes, tasks, grade_parts, plan }
  } catch (e) {
    if (e instanceof Invalid) throw new Error(`Archivo no válido: ${e.message}`)
    throw e
  }
}
