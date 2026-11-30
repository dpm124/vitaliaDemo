/**
 * Módulo Salud (gimnasio). Tablas health_* (ver supabase/health.sql).
 * Un entreno es un día; cada serie apunta a un entreno y a un ejercicio del catálogo.
 */

/** weight: con peso (más es mejor) · assisted: máquina asistida, el peso es la ayuda (menos es mejor) · reps: solo repeticiones */
export type Mode = 'weight' | 'assisted' | 'reps'

export interface Exercise {
  id: string
  name: string
  /** grupo muscular: Pecho, Espalda, Pierna… */
  muscle: string
  mode: Mode
  /** cuánto suben o bajan los botones + / − del peso */
  step: number
  archived: boolean
}

export interface Session {
  id: string
  date: string
  note: string
}

export interface WorkSet {
  id: string
  session_id: string
  exercise_id: string
  /** número de serie dentro del ejercicio ese día (1, 2, 3…) */
  position: number
  reps: number
  /** kg (o kg de ayuda si el ejercicio es asistido); null si es solo de repeticiones */
  weight: number | null
  note: string
  /** lo pone la base de datos; sirve para mostrar los ejercicios en el orden en que se hicieron */
  created_at?: string
}

export interface BodyWeight {
  id: string
  date: string
  kg: number
  note: string
}

export interface Daily {
  id: string
  date: string
  creatine: boolean
  /** pastilla de por la mañana */
  pill: boolean
  /** insulina lenta de por la noche */
  insulin: boolean
  /** vasos de agua */
  water: number
}

export interface Settings {
  water_glass_ml: number
  water_goal: number
}

/** Clave para copiar los datos a Google Sheets: solo se guarda su huella */
export interface ExportKey {
  token_hash: string | null
  last_used_at: string | null
}

export type Tables = {
  exercises: Exercise
  sessions: Session
  sets: WorkSet
  weights: BodyWeight
  daily: Daily
}
export type TableName = keyof Tables
