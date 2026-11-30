import type { ClassSlot, GradePart, PlanItem, Subject, Task } from './types'

const DAY = 86_400_000
const toUTC = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
const fromUTC = (t: number) => new Date(t).toISOString().slice(0, 10)

export const addDays = (iso: string, n: number) => fromUTC(toUTC(iso) + n * DAY)
/** Días que faltan desde `from` hasta `to` (negativo si ya pasó) */
export const daysBetween = (from: string, to: string) => Math.round((toUTC(to) - toUTC(from)) / DAY)
/** 1 = lunes … 7 = domingo */
export const weekday = (iso: string) => ((new Date(toUTC(iso)).getUTCDay() + 6) % 7) + 1
/** Lunes de la semana de esa fecha */
export const mondayOf = (iso: string) => addDays(iso, 1 - weekday(iso))

export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
export const WD_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "mié 9 dic" */
export function dateLabel(iso: string) {
  const [, m, d] = iso.split('-').map(Number)
  return `${WEEKDAYS[weekday(iso) - 1].slice(0, 3).toLowerCase()} ${d} ${MONTHS[m - 1]}`
}

/** "hoy", "mañana", "en 5 días", "hace 2 días" */
export function relDays(n: number) {
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  return n > 0 ? `en ${n} días` : `hace ${-n} días`
}

export type Urgency = 'late' | 'urgent' | 'soon' | 'later'
/** atrasada · urgente (≤ 3 días) · esta semana y la que viene (≤ 14) · con margen */
export function urgency(days: number): Urgency {
  if (days < 0) return 'late'
  if (days <= 3) return 'urgent'
  if (days <= 14) return 'soon'
  return 'later'
}

/**
 * ¿Sigue pendiente? Una entrega lo está hasta que la marcas como entregada (aunque se pase la fecha).
 * Un examen deja de estarlo cuando pasa su día.
 */
export const isOpen = (t: Task, today: string) => !t.done && (t.kind === 'entrega' || t.due_date >= today)

/** Pendientes ordenadas por fecha (las atrasadas primero, porque son las más antiguas) */
export function pending(tasks: Task[], today: string) {
  return tasks.filter((t) => isOpen(t, today)).sort((a, b) => a.due_date.localeCompare(b.due_date) || a.kind.localeCompare(b.kind))
}

/** Próximos exámenes (no hechos y desde hoy) */
export function upcomingExams(tasks: Task[], today: string) {
  return tasks.filter((t) => t.kind === 'examen' && !t.done && t.due_date >= today).sort((a, b) => a.due_date.localeCompare(b.due_date))
}

/** "08:30:00" → "08:30" */
export const hhmm = (t: string) => t.slice(0, 5)

/** Clases de un día de la semana, en orden */
export function classesOn(classes: ClassSlot[], wd: number) {
  return classes.filter((c) => c.weekday === wd).sort((a, b) => hhmm(a.start_time).localeCompare(hhmm(b.start_time)))
}

/** Franjas horarias distintas del horario (para la tabla semanal) */
export function timeSlots(classes: ClassSlot[]) {
  const seen = new Map<string, { start: string; end: string }>()
  for (const c of classes) seen.set(`${hhmm(c.start_time)}-${hhmm(c.end_time)}`, { start: hhmm(c.start_time), end: hhmm(c.end_time) })
  return [...seen.values()].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
}

/** Días de la semana que tienen clase (siempre lunes a viernes; sábado y domingo solo si hay algo) */
export function scheduleDays(classes: ClassSlot[]) {
  const days = [1, 2, 3, 4, 5]
  for (const d of [6, 7]) if (classes.some((c) => c.weekday === d)) days.push(d)
  return days
}

export interface GradeSummary {
  /** suma de los pesos de todas las partes */
  totalWeight: number
  /** peso de las partes que ya tienen nota */
  gradedWeight: number
  /** puntos ya asegurados sobre 10 (nota × peso) */
  earned: number
  /** nota final si todo lo que falta sale igual que la media actual; null si no hay notas */
  average: number | null
  /** nota media que necesitas en lo que falta para aprobar; null si no queda nada por evaluar */
  needed: number | null
  /** true si ya tienes el aprobado asegurado aunque saques 0 en lo que falta */
  passed: boolean
  /** true si ya no se puede aprobar ni sacando 10 en lo que falta */
  impossible: boolean
}

const r2 = (n: number) => Math.round(n * 100) / 100

export function gradeSummary(parts: GradePart[], passMark: number): GradeSummary {
  const totalWeight = r2(parts.reduce((s, p) => s + p.weight, 0))
  const graded = parts.filter((p) => p.grade != null)
  const gradedWeight = r2(graded.reduce((s, p) => s + p.weight, 0))
  const earned = r2(graded.reduce((s, p) => s + (p.weight * (p.grade as number)) / 100, 0))
  const average = gradedWeight > 0 ? r2((earned / gradedWeight) * 100) : null
  const remaining = Math.max(0, 100 - gradedWeight)
  const needed = remaining > 0 && gradedWeight < totalWeight ? r2(((passMark - earned) / remaining) * 100) : null
  return {
    totalWeight,
    gradedWeight,
    earned,
    average,
    needed: needed == null ? null : Math.max(0, needed),
    passed: earned >= passMark,
    impossible: needed != null && needed > 10,
  }
}

export const fmtGrade = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '').replace('.', ','))

/** Plan de un día, en el orden en que se apuntó */
export const planOn = (plan: PlanItem[], date: string) => plan.filter((p) => p.date === date)

/** Las celdas (con fechas) de la cuadrícula de un mes, empezando en lunes */
export function monthGrid(ym: string) {
  const first = `${ym}-01`
  const start = mondayOf(first)
  const [y, m] = ym.split('-').map(Number)
  const last = fromUTC(Date.UTC(y, m, 0))
  const end = addDays(mondayOf(last), 6)
  const out: string[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d)
  return out
}

export const subjectMap = (subjects: Subject[]) => new Map(subjects.map((s) => [s.id, s]))

/** Colores para asignaturas nuevas (se reparten en orden) */
export const PALETTE = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b']
export const nextColor = (subjects: Subject[]) => PALETTE[subjects.length % PALETTE.length]

const STOP = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a'])
/** Nombre corto para las celdas del horario: "Sistemas Inteligentes" → "Sist. Int.", "Seguridad" → "Segur." */
export function shortName(name: string) {
  const n = name.trim()
  if (n.length <= 7) return n
  const words = n.split(/\s+/).filter((w) => !STOP.has(w.toLowerCase()))
  if (words.length === 1) return `${words[0].slice(0, 5)}.`
  const cut = (w: string, k: number) => (w.length <= k + 1 ? w : `${w.slice(0, k)}.`)
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)
  return `${cut(words[0], 4)} ${cap(cut(words[1], 3))}`
}
