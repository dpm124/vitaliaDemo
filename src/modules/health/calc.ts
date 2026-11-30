import type { Exercise, Mode, Session, WorkSet } from './types'

/** Lo mínimo de una serie para compararla */
export type Effort = Pick<WorkSet, 'reps' | 'weight'>

/**
 * ¿Es a mejor que b?
 *  - weight: más peso; a igual peso, más repeticiones
 *  - assisted: menos ayuda; a igual ayuda, más repeticiones
 *  - reps: más repeticiones
 * Una serie de 0 repeticiones nunca es mejor que una hecha.
 */
export function better(mode: Mode, a: Effort, b: Effort): boolean {
  if ((a.reps > 0) !== (b.reps > 0)) return a.reps > 0
  if (mode === 'reps') return a.reps > b.reps
  const wa = a.weight ?? 0
  const wb = b.weight ?? 0
  if (wa !== wb) return mode === 'weight' ? wa > wb : wa < wb
  return a.reps > b.reps
}

/** La mejor serie de una lista (null si está vacía) */
export function topSet<T extends Effort>(mode: Mode, sets: T[]): T | null {
  let best: T | null = null
  for (const s of sets) if (!best || better(mode, s, best)) best = s
  return best
}

/** El número que se dibuja en la gráfica: kg (o kg de ayuda) o repeticiones */
export const metric = (mode: Mode, s: Effort) => (mode === 'reps' ? s.reps : (s.weight ?? 0))

export interface Entry {
  date: string
  session_id: string
  /** series de ese día, por orden */
  sets: WorkSet[]
  top: WorkSet
}

const byPosition = (a: WorkSet, b: WorkSet) => a.position - b.position

/** Historial de un ejercicio: un punto por entreno, del más antiguo al más reciente */
export function history(exerciseId: string, mode: Mode, sessions: Session[], sets: WorkSet[]): Entry[] {
  const dateOf = new Map(sessions.map((s) => [s.id, s.date]))
  const groups = new Map<string, WorkSet[]>()
  for (const s of sets) {
    if (s.exercise_id !== exerciseId || !dateOf.has(s.session_id)) continue
    const g = groups.get(s.session_id)
    if (g) g.push(s)
    else groups.set(s.session_id, [s])
  }
  return [...groups.entries()]
    .map(([session_id, g]) => {
      const sorted = g.sort(byPosition)
      return { date: dateOf.get(session_id)!, session_id, sets: sorted, top: topSet(mode, sorted)! }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

export interface Summary {
  first: number
  last: number
  best: number
  bestDate: string
  /** positivo = has mejorado (más kg, más reps o menos ayuda) */
  change: number
  count: number
  lastDate: string
}

export function summarize(entries: Entry[], mode: Mode): Summary | null {
  if (!entries.length) return null
  const first = entries[0]
  const last = entries[entries.length - 1]
  let best = entries[0]
  for (const e of entries) if (better(mode, e.top, best.top)) best = e
  const a = metric(mode, first.top)
  const z = metric(mode, last.top)
  return {
    first: a,
    last: z,
    best: metric(mode, best.top),
    bestDate: best.date,
    change: round(mode === 'assisted' ? a - z : z - a),
    count: entries.length,
    lastDate: last.date,
  }
}

/** true si la serie supera todo lo hecho en ese ejercicio en entrenos anteriores (y había alguno) */
export function isRecord(mode: Mode, set: Effort, earlier: Effort[]): boolean {
  if (!earlier.length || set.reps <= 0) return false
  return earlier.every((e) => better(mode, set, e))
}

/** Series de un ejercicio en entrenos anteriores a una fecha */
export function setsBefore(exerciseId: string, date: string, sessions: Session[], sets: WorkSet[]): WorkSet[] {
  const before = new Set(sessions.filter((s) => s.date < date).map((s) => s.id))
  return sets.filter((s) => s.exercise_id === exerciseId && before.has(s.session_id))
}

/** El último entreno anterior a una fecha en el que se hizo el ejercicio */
export function previousEntry(exerciseId: string, mode: Mode, date: string, sessions: Session[], sets: WorkSet[]): Entry | null {
  const h = history(exerciseId, mode, sessions, sets).filter((e) => e.date < date)
  return h.length ? h[h.length - 1] : null
}

/**
 * Lo que se propone para la siguiente serie, para que apuntarla sea un toque:
 * la misma serie del último día; si ese día hubo menos series, repetir la última de hoy.
 */
export function suggest(ex: Pick<Exercise, 'id' | 'mode'>, date: string, sessions: Session[], sets: WorkSet[]): Effort {
  const todayIds = new Set(sessions.filter((s) => s.date === date).map((s) => s.id))
  const today = sets.filter((s) => s.exercise_id === ex.id && todayIds.has(s.session_id)).sort(byPosition)
  const prev = previousEntry(ex.id, ex.mode, date, sessions, sets)?.sets ?? []
  const pick = prev[today.length] ?? today[today.length - 1] ?? prev[prev.length - 1]
  const weight = ex.mode === 'reps' ? null : (pick?.weight ?? 0)
  return { reps: pick?.reps || 12, weight }
}

/** Sube o baja un peso un paso, sin bajar de 0 y sin decimales raros */
export function stepValue(value: number, step: number, dir: 1 | -1): number {
  return Math.max(0, round(value + dir * step))
}

/** Ejercicios activos: primero los usados más recientemente, luego el resto por nombre */
export function recentExercises(exercises: Exercise[], sessions: Session[], sets: WorkSet[]): Exercise[] {
  const dateOf = new Map(sessions.map((s) => [s.id, s.date]))
  const last = new Map<string, string>()
  for (const s of sets) {
    const d = dateOf.get(s.session_id)
    if (d && d > (last.get(s.exercise_id) ?? '')) last.set(s.exercise_id, d)
  }
  return exercises
    .filter((e) => !e.archived)
    .sort((a, b) => (last.get(b.id) ?? '').localeCompare(last.get(a.id) ?? '') || a.name.localeCompare(b.name, 'es'))
}

/** Grupos musculares en uso, en orden alfabético */
export function muscles(exercises: Exercise[]): string[] {
  return [...new Set(exercises.filter((e) => !e.archived && e.muscle).map((e) => e.muscle))].sort((a, b) => a.localeCompare(b, 'es'))
}

/** Entrenos recientes con los ejercicios que se hicieron, para repetir uno con un toque */
export function recentRoutines(sessions: Session[], sets: WorkSet[], before: string, limit = 3): { session: Session; exerciseIds: string[] }[] {
  const out: { session: Session; exerciseIds: string[] }[] = []
  const seen = new Set<string>()
  for (const s of [...sessions].filter((x) => x.date < before).sort((a, b) => b.date.localeCompare(a.date))) {
    const ids = exerciseOrder(sets.filter((x) => x.session_id === s.id))
    const key = [...ids].sort().join(',')
    if (!ids.length || seen.has(key)) continue
    seen.add(key)
    out.push({ session: s, exerciseIds: ids })
    if (out.length >= limit) break
  }
  return out
}

/** Ejercicios de un entreno en el orden en que se empezaron */
export function exerciseOrder(sets: WorkSet[]): string[] {
  const ids: string[] = []
  for (const w of [...sets].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '')))
    if (!ids.includes(w.exercise_id)) ids.push(w.exercise_id)
  return ids
}

/** Días de una lista de fechas AAAA-MM-DD que caen en un mes AAAA-MM */
export const inMonth = (dates: string[], ym: string) => dates.filter((d) => d.startsWith(ym))

export const round = (n: number) => Math.round(n * 100) / 100

/** 12,5 (coma decimal, sin ceros de más) */
export const num = (n: number) => String(round(n)).replace('.', ',')

/** Texto de una serie: "12 × 10 kg", "12 × ayuda 40 kg", "12 reps" */
/**
 * Pasar las series de un día a otro ejercicio (si se apuntaron en el que no era).
 * Van detrás de las que ya tuviera ese ejercicio ese día; si el nuevo es solo de repeticiones pierden el peso.
 */
export function moveSets(from: WorkSet[], toMode: Mode, toSets: WorkSet[]): { id: string; position: number; weight: number | null }[] {
  const start = toSets.reduce((m, s) => Math.max(m, s.position), 0)
  return [...from]
    .sort((a, b) => a.position - b.position)
    .map((s, i) => ({
      id: s.id,
      position: Math.min(100, start + i + 1),
      weight: toMode === 'reps' ? null : (s.weight ?? 0),
    }))
}

export function setText(mode: Mode, s: Effort): string {
  if (mode === 'reps' || s.weight == null) return `${s.reps} reps`
  if (mode === 'assisted') return s.weight === 0 ? `${s.reps} × sin ayuda` : `${s.reps} × ayuda ${num(s.weight)} kg`
  return `${s.reps} × ${num(s.weight)} kg`
}

/** Unidad de la gráfica de un ejercicio */
export const unit = (mode: Mode) => (mode === 'reps' ? 'reps' : 'kg')

/** Litros bebidos con n vasos */
export const liters = (glasses: number, glassMl: number) => round((glasses * glassMl) / 1000)

const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
/** "sáb 15/11" */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${DAYS[new Date(y, m - 1, d).getDay()]} ${d}/${m}`
}

/** Suma días a una fecha AAAA-MM-DD */
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const x = new Date(y, m - 1, d + n)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
