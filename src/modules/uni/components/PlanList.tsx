import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { planOn, subjectMap } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import { DoneBox, SubjectTag } from './bits'

/** Lo que toca estudiar un día: marcar con un toque y añadir en una línea */
export function PlanList({ date }: { date: string }) {
  const { data, run, patch } = useStore()
  const items = planOn(data.plan, date)
  const subjects = data.subjects.filter((s) => !s.archived)
  const byId = subjectMap(data.subjects)
  const [text, setText] = useState('')
  const [subjectId, setSubjectId] = useState<string | null>(subjects[0]?.id ?? null)
  const [adding, setAdding] = useState(false)

  async function add() {
    const t = text.trim()
    if (!t) return
    const ok = await run(() => db.insert('plan', [{ date, subject_id: subjectId, text: t.slice(0, 120), done: false }]))
    if (ok) setText('')
  }

  return (
    <div className="space-y-1">
      {items.map((p) => (
        <div key={p.id} className={`group flex items-center gap-3 py-1.5 ${p.done ? 'opacity-60' : ''}`}>
          <DoneBox done={p.done} onToggle={() => patch('plan', p.id, { done: !p.done })} label={p.done ? `Desmarcar ${p.text}` : `Marcar ${p.text} como hecho`} />
          <div className="min-w-0 flex-1">
            <div className={`truncate font-medium ${p.done ? 'line-through' : ''}`}>{p.text}</div>
            <SubjectTag subject={p.subject_id ? byId.get(p.subject_id) : null} />
          </div>
          <button className="rounded-full p-1.5 muted hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => run(() => db.remove('plan', p.id))} aria-label={`Quitar ${p.text}`}>
            <X size={16} />
          </button>
        </div>
      ))}
      {!items.length && !adding && <p className="py-1 text-sm muted">Nada planeado.</p>}
      {adding ? (
        <div className="space-y-2 pt-2">
          <div className="flex flex-wrap gap-1.5">
            {subjects.map((s) => (
              <button
                key={s.id}
                className={`chip px-2.5 py-1 text-xs ring-1 ${subjectId === s.id ? 'text-white ring-transparent' : 'ring-slate-200 dark:ring-slate-700'}`}
                style={subjectId === s.id ? { background: s.color } : undefined}
                onClick={() => setSubjectId(s.id)}
              >
                {s.name}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <input className="input" value={text} maxLength={120} onChange={(e) => setText(e.target.value)} placeholder="Tema 4, repasar, simulacro…" autoFocus aria-label="Qué estudiar" />
            <button className="btn-primary px-3" aria-label="Añadir al plan" disabled={!text.trim()}>
              <Plus size={18} />
            </button>
          </form>
        </div>
      ) : (
        <button className="mt-1 flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setAdding(true)}>
          <Plus size={16} /> Añadir al plan
        </button>
      )}
    </div>
  )
}
