import { useState } from 'react'
import { DeleteButton } from '../../../core/ui'
import { db } from '../db'
import { useStore } from '../store'
import type { Task, TaskKind } from '../types'

const DEFAULT_CATEGORIES: Record<TaskKind, string[]> = {
  entrega: ['Lab', 'Teoría', 'Trabajo', 'Presentación', 'Documento'],
  examen: ['Final', 'Parcial', 'Extraordinaria'],
}

/** Crear o editar una entrega o un examen */
export function TaskForm({ task, initial, onDone }: { task?: Task; initial?: Partial<Task>; onDone: () => void }) {
  const { data, run } = useStore()
  const subjects = data.subjects.filter((s) => !s.archived || s.id === task?.subject_id)
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? initial?.kind ?? 'entrega')
  const [subjectId, setSubjectId] = useState<string | null>(task?.subject_id ?? initial?.subject_id ?? subjects[0]?.id ?? null)
  const [date, setDate] = useState(task?.due_date ?? initial?.due_date ?? '')
  const [title, setTitle] = useState(task?.title ?? '')
  const [category, setCategory] = useState(task?.category ?? '')
  const [note, setNote] = useState(task?.note ?? '')
  const [err, setErr] = useState('')

  const used = data.tasks.filter((t) => t.kind === kind && t.category).map((t) => t.category)
  const cats = [...new Set([...DEFAULT_CATEGORIES[kind], ...used])].slice(0, 10)

  async function save() {
    const t = title.trim() || (kind === 'examen' ? 'Examen' : '')
    if (!t) return setErr('Ponle un título.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr('Elige la fecha.')
    const row = { kind, subject_id: subjectId, due_date: date, title: t.slice(0, 120), category: category.trim().slice(0, 30), note: note.trim().slice(0, 500) }
    const ok = await run(() => (task ? db.update('tasks', task.id, row) : db.insert('tasks', [{ ...row, done: false }])))
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(['entrega', 'examen'] as const).map((k) => (
          <button key={k} className={`rounded-lg py-2 text-sm font-medium ${kind === k ? 'bg-white shadow-xs dark:bg-slate-900' : 'muted'}`} onClick={() => setKind(k)}>
            {k === 'entrega' ? 'Entrega' : 'Examen'}
          </button>
        ))}
      </div>

      <div>
        <span className="label">Asignatura</span>
        <div className="flex flex-wrap gap-2">
          {subjects.map((s) => (
            <button
              key={s.id}
              className={`chip ring-1 ${subjectId === s.id ? 'text-white ring-transparent' : 'ring-slate-200 dark:ring-slate-700'}`}
              style={subjectId === s.id ? { background: s.color } : undefined}
              onClick={() => setSubjectId(s.id)}
            >
              {s.name}
            </button>
          ))}
          <button className={`chip ring-1 ${subjectId === null ? 'bg-slate-700 text-white ring-transparent' : 'ring-slate-200 dark:ring-slate-700'}`} onClick={() => setSubjectId(null)}>
            General
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 block">
          <span className="label">{kind === 'examen' ? 'Qué examen' : 'Qué hay que entregar'}</span>
          <input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'examen' ? 'Final ordinaria' : 'Práctica 2'} autoFocus={!task} />
        </label>
        <label className="col-span-2 block">
          <span className="label">Fecha</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      <div>
        <span className="label">Etiqueta (opcional)</span>
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => (
            <button key={c} className={`chip ${category === c ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setCategory(category === c ? '' : c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="label">Nota (opcional)</span>
        <textarea className="input min-h-16" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Aula, temas que entran, grupo…" />
      </label>

      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {task && <DeleteButton onConfirm={() => run(() => db.remove('tasks', task.id)).then((ok) => ok && onDone())} />}
        <button className="btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
    </div>
  )
}
