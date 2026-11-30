import type { ModuleBackup } from '../../core/download'
import { exportHealth } from './importExport'
import { loadAll, type Data } from './store'

const MODE = { weight: 'Peso', assisted: 'Asistida', reps: 'Solo repeticiones' } as const

/** Descarga de los datos de Salud: copia completa (se puede importar) y hoja de cálculo */
export const healthBackup: ModuleBackup = {
  file: 'salud',
  load: async () => exportHealth(await loadAll()),
  sheets(raw) {
    const d = raw as unknown as Data
    const ex = new Map(d.exercises.map((e) => [e.id, e]))
    const day = new Map(d.sessions.map((s) => [s.id, s.date]))
    const sets = [...d.sets].sort((a, b) => (day.get(b.session_id) ?? '').localeCompare(day.get(a.session_id) ?? '') || a.exercise_id.localeCompare(b.exercise_id) || a.position - b.position)
    const byDate = <T extends { date: string }>(r: T[]) => [...r].sort((a, b) => b.date.localeCompare(a.date))
    return [
      {
        name: 'Series',
        columns: ['Fecha', 'Ejercicio', 'Grupo', 'Serie', 'Repeticiones', 'Peso (kg)', 'Nota'],
        rows: sets.map((s) => {
          const e = ex.get(s.exercise_id)
          return [day.get(s.session_id), e?.name, e?.muscle, s.position, s.reps, s.weight == null ? null : Number(s.weight), s.note]
        }),
      },
      { name: 'Entrenos', columns: ['Fecha', 'Nota'], rows: byDate(d.sessions).map((s) => [s.date, s.note]) },
      { name: 'Peso corporal', columns: ['Fecha', 'Peso (kg)', 'Nota'], rows: byDate(d.weights).map((w) => [w.date, Number(w.kg), w.note]) },
      {
        name: 'Cada día',
        columns: ['Fecha', 'Pastilla de la mañana', 'Insulina de la noche', 'Creatina', 'Vasos de agua'],
        rows: byDate(d.daily).map((x) => [x.date, x.pill, x.insulin, x.creatine, x.water]),
      },
      { name: 'Ejercicios', columns: ['Nombre', 'Grupo', 'Tipo', 'Archivado'], rows: d.exercises.map((e) => [e.name, e.muscle, MODE[e.mode] ?? e.mode, e.archived]) },
    ]
  },
}
