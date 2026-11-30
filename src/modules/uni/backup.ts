import type { ModuleBackup } from '../../core/download'
import { exportUni } from './importExport'
import { hhmm, WEEKDAYS } from './calc'
import { loadAll, type Data } from './store'

/** Descarga de los datos de Uni: copia completa (se puede importar) y hoja de cálculo */
export const uniBackup: ModuleBackup = {
  file: 'uni',
  load: async () => exportUni(await loadAll()),
  sheets(raw) {
    const d = raw as unknown as Data
    const sub = new Map(d.subjects.map((s) => [s.id, s.name]))
    const name = (id: string | null) => (id ? sub.get(id) : '')
    return [
      {
        name: 'Entregas y exámenes',
        columns: ['Fecha', 'Asignatura', 'Tipo', 'Categoría', 'Título', 'Hecho', 'Nota'],
        rows: [...d.tasks].sort((a, b) => a.due_date.localeCompare(b.due_date)).map((t) => [t.due_date, name(t.subject_id), t.kind === 'examen' ? 'Examen' : 'Entrega', t.category, t.title, t.done, t.note]),
      },
      {
        name: 'Horario',
        columns: ['Día', 'Empieza', 'Termina', 'Asignatura', 'Tipo', 'Aula'],
        rows: [...d.classes].sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)).map((c) => [WEEKDAYS[c.weekday - 1], hhmm(c.start_time), hhmm(c.end_time), name(c.subject_id), c.kind === 'lab' ? 'Laboratorio' : 'Teoría', c.room]),
      },
      {
        name: 'Notas',
        columns: ['Asignatura', 'Parte', 'Peso (%)', 'Nota'],
        rows: [...d.grade_parts].sort((a, b) => (name(a.subject_id) ?? '').localeCompare(name(b.subject_id) ?? '') || a.position - b.position).map((g) => [name(g.subject_id), g.name, Number(g.weight), g.grade == null ? null : Number(g.grade)]),
      },
      { name: 'Plan de estudio', columns: ['Fecha', 'Asignatura', 'Qué', 'Hecho'], rows: [...d.plan].sort((a, b) => a.date.localeCompare(b.date)).map((p) => [p.date, name(p.subject_id), p.text, p.done]) },
      { name: 'Asignaturas', columns: ['Nombre', 'Archivada'], rows: d.subjects.map((s) => [s.name, s.archived]) },
    ]
  },
}
