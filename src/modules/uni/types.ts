/**
 * Módulo Uni. Tablas uni_* (ver supabase/uni.sql).
 * Todo cuelga de una asignatura: horario, entregas y exámenes, ponderaciones y plan de estudio.
 */

export interface Subject {
  id: string
  name: string
  /** color fijo de la asignatura en toda la app (#rrggbb) */
  color: string
  archived: boolean
}

export type ClassKind = 'teoria' | 'lab'

/** Una clase del horario semanal fijo */
export interface ClassSlot {
  id: string
  subject_id: string
  /** 1 = lunes … 7 = domingo */
  weekday: number
  /** "HH:MM" (la base de datos puede devolver "HH:MM:SS") */
  start_time: string
  end_time: string
  kind: ClassKind
  room: string
}

export type TaskKind = 'entrega' | 'examen'

/** Entrega o examen: todo lo que tiene fecha límite */
export interface Task {
  id: string
  subject_id: string | null
  due_date: string
  kind: TaskKind
  /** etiqueta libre: Lab, Teoría, Trabajo, Presentación, Parcial… */
  category: string
  title: string
  done: boolean
  note: string
}

/** Una parte de la evaluación de una asignatura */
export interface GradePart {
  id: string
  subject_id: string
  name: string
  /** % sobre la nota final */
  weight: number
  /** nota sobre 10; null si aún no la tienes */
  grade: number | null
  position: number
}

/** Qué estudiar un día */
export interface PlanItem {
  id: string
  subject_id: string | null
  date: string
  text: string
  done: boolean
}

export interface Settings {
  /** nota para aprobar, sobre 10 */
  pass_mark: number
}

export type Tables = {
  subjects: Subject
  classes: ClassSlot
  tasks: Task
  grade_parts: GradePart
  plan: PlanItem
}
export type TableName = keyof Tables
