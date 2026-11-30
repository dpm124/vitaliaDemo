import { db } from './db'
import { header } from '../../core/download'
import type { Data } from './store'
import type { HealthBackup } from './validate'

/**
 * Copia de seguridad / importación del módulo Salud (JSON).
 * Importar dos veces el mismo archivo no duplica nada:
 *  - los ejercicios se reutilizan si ya hay uno con el mismo nombre
 *  - los entrenos, el peso y los checks diarios van por fecha (uno por día)
 *  - una serie no se añade si ese día ya hay una del mismo ejercicio con el mismo número
 */
export function exportHealth(d: Data) {
  const { settings, exercises, sessions, sets, weights, daily } = d
  const clean = sets.map(({ created_at: _c, ...s }) => s)
  return { ...header('health'), settings, exercises, sessions, sets: clean, weights, daily }
}

export async function importHealth(b: HealthBackup, current: Data) {
  const ex = new Map<string, string>()
  const ses = new Map<string, string>()
  let newExercises = 0

  for (const e of b.exercises) {
    const found = current.exercises.find((x) => x.name.toLowerCase() === e.name.toLowerCase())
    if (found) ex.set(e.id, found.id)
    else {
      const { id, ...rest } = e
      ex.set(id, (await db.insert('exercises', [rest]))[0].id)
      newExercises++
    }
  }

  const existingSessionDates = new Map(current.sessions.map((s) => [s.date, s]))
  const toCreate = b.sessions.filter((s) => !existingSessionDates.has(s.date))
  for (const s of b.sessions) {
    const found = existingSessionDates.get(s.date)
    if (!found) continue
    ses.set(s.id, found.id)
    if (!found.note && s.note) await db.update('sessions', found.id, { note: s.note })
  }
  for (let i = 0; i < toCreate.length; i += 500) {
    const chunk = toCreate.slice(i, i + 500)
    const created = new Map((await db.insert('sessions', chunk.map(({ id: _id, ...s }) => s))).map((r) => [r.date, r.id]))
    for (const s of chunk) ses.set(s.id, created.get(s.date)!)
  }

  const taken = new Set(current.sets.map((s) => `${s.session_id}|${s.exercise_id}|${s.position}`))
  const rows = b.sets
    .filter((s) => ex.has(s.exercise_id) && ses.has(s.session_id))
    .map(({ id: _id, ...s }) => ({ ...s, session_id: ses.get(s.session_id)!, exercise_id: ex.get(s.exercise_id)! }))
    .filter((s) => {
      const k = `${s.session_id}|${s.exercise_id}|${s.position}`
      if (taken.has(k)) return false
      taken.add(k)
      return true
    })
  for (let i = 0; i < rows.length; i += 500) await db.insert('sets', rows.slice(i, i + 500))

  // peso y checks diarios: uno por día (si ya había uno ese día, se queda el del archivo)
  if (b.weights.length) await db.insert('weights', b.weights.map(({ id: _id, ...w }) => w))
  if (b.daily.length) await db.insert('daily', b.daily.map(({ id: _id, ...d }) => d))
  if (b.settings) await db.saveSettings(b.settings)

  return { exercises: newExercises, sessions: toCreate.length, sets: rows.length, weights: b.weights.length, days: b.daily.length }
}
