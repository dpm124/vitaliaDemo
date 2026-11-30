import type { BodyWeight, Daily, Exercise, Mode, Session, Settings, WorkSet } from './types'

/**
 * Valida un archivo de importación del módulo Salud antes de tocar la base de datos.
 * Los límites son los mismos que impone la base de datos (supabase/health.sql): un archivo
 * malformado o manipulado se rechaza entero con un mensaje claro en vez de a medias.
 */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024
const MAX_ROWS = 50_000
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const MODES: readonly Mode[] = ['weight', 'assisted', 'reps']

export interface HealthBackup {
  settings?: Settings
  exercises: Exercise[]
  sessions: Session[]
  sets: WorkSet[]
  weights: BodyWeight[]
  daily: Daily[]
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
function unique<T>(rows: T[], key: (r: T) => string, what: string) {
  const seen = new Set<string>()
  for (const r of rows) {
    const k = key(r)
    if (seen.has(k)) fail(`${what} repetido: ${k}`)
    seen.add(k)
  }
}

export function parseHealthBackup(raw: unknown): HealthBackup {
  try {
    const b = obj(raw, 'archivo')
    if (b.module != null && b.module !== 'health') fail('este archivo no es del módulo Salud')
    const exercises = list(b.exercises, 'ejercicios').map((x, i) => {
      const e = obj(x, `ejercicio ${i + 1}`)
      const mode = (e.mode ?? 'weight') as Mode
      if (!MODES.includes(mode)) fail(`ejercicio ${i + 1}: tipo no válido`)
      return {
        id: id(e.id, `ejercicio ${i + 1}`),
        name: str(e.name, `ejercicio ${i + 1}: nombre`, 60, 1),
        muscle: str(e.muscle, `ejercicio ${i + 1}: grupo`, 30),
        mode,
        step: num(e.step ?? 2.5, `ejercicio ${i + 1}: paso`, 0.01, 50),
        archived: e.archived === true,
      }
    })
    unique(exercises, (e) => e.name.toLowerCase(), 'Ejercicio')
    const exIds = new Set(exercises.map((e) => e.id))
    const modeOf = new Map(exercises.map((e) => [e.id, e.mode]))

    const sessions = list(b.sessions, 'entrenos').map((x, i) => {
      const s = obj(x, `entreno ${i + 1}`)
      return { id: id(s.id, `entreno ${i + 1}`), date: date(s.date, `entreno ${i + 1}: fecha`), note: str(s.note, `entreno ${i + 1}: nota`, 300) }
    })
    unique(sessions, (s) => s.date, 'Entreno del día')
    const sesIds = new Set(sessions.map((s) => s.id))

    const sets = list(b.sets, 'series').map((x, i) => {
      const s = obj(x, `serie ${i + 1}`)
      const exercise_id = id(s.exercise_id, `serie ${i + 1}: ejercicio`)
      const session_id = id(s.session_id, `serie ${i + 1}: entreno`)
      if (!exIds.has(exercise_id)) fail(`serie ${i + 1}: el ejercicio no está en el archivo`)
      if (!sesIds.has(session_id)) fail(`serie ${i + 1}: el entreno no está en el archivo`)
      const noWeight = s.weight == null || s.weight === '' || modeOf.get(exercise_id) === 'reps'
      return {
        id: id(s.id ?? `serie-${i + 1}`, `serie ${i + 1}`),
        session_id,
        exercise_id,
        position: int(s.position ?? 1, `serie ${i + 1}: número`, 1, 100),
        reps: int(s.reps, `serie ${i + 1}: repeticiones`, 0, 1000),
        weight: noWeight ? null : num(s.weight, `serie ${i + 1}: peso`, 0, 1000),
        note: str(s.note, `serie ${i + 1}: nota`, 200),
      }
    })

    const weights = list(b.weights, 'pesos').map((x, i) => {
      const w = obj(x, `peso ${i + 1}`)
      return {
        id: id(w.id ?? `peso-${i + 1}`, `peso ${i + 1}`),
        date: date(w.date, `peso ${i + 1}: fecha`),
        kg: num(w.kg, `peso ${i + 1}: kg`, 20, 400),
        note: str(w.note, `peso ${i + 1}: nota`, 200),
      }
    })
    unique(weights, (w) => w.date, 'Peso del día')

    const daily = list(b.daily, 'días').map((x, i) => {
      const d = obj(x, `día ${i + 1}`)
      return {
        id: id(d.id ?? `dia-${i + 1}`, `día ${i + 1}`),
        date: date(d.date, `día ${i + 1}: fecha`),
        creatine: d.creatine === true,
        pill: d.pill === true,
        insulin: d.insulin === true,
        water: int(d.water ?? 0, `día ${i + 1}: vasos de agua`, 0, 50),
      }
    })
    unique(daily, (d) => d.date, 'Día')

    const out: HealthBackup = { exercises, sessions, sets, weights, daily }
    if (b.settings != null) {
      const s = obj(b.settings, 'ajustes')
      out.settings = {
        water_glass_ml: int(s.water_glass_ml ?? 600, 'ajustes: tamaño del vaso', 50, 3000),
        water_goal: int(s.water_goal ?? 5, 'ajustes: vasos al día', 1, 30),
      }
    }
    return out
  } catch (e) {
    if (e instanceof Invalid) throw new Error(`Archivo no válido. ${e.message}`)
    throw e
  }
}
