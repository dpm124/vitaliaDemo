import { useState } from 'react'
import { Archive, ArchiveRestore } from 'lucide-react'
import { DeleteButton } from '../../../core/ui'
import { muscles } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import type { Exercise, Mode } from '../types'
import { friendly } from './bits'

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'weight', label: 'Con peso', hint: 'Más kilos es mejor' },
  { id: 'assisted', label: 'Asistida', hint: 'El peso es la ayuda: menos es mejor' },
  { id: 'reps', label: 'Solo reps', hint: 'Sin peso, cuentan las repeticiones' },
]

/** Alta y edición de un ejercicio del catálogo */
export function ExerciseForm({ exercise, onDone }: { exercise?: Exercise; onDone: (created?: Exercise) => void }) {
  const { data, run } = useStore()
  const [name, setName] = useState(exercise?.name ?? '')
  const [muscle, setMuscle] = useState(exercise?.muscle ?? '')
  const [mode, setMode] = useState<Mode>(exercise?.mode ?? 'weight')
  const [step, setStep] = useState(String(exercise?.step ?? 2.5).replace('.', ','))
  const [err, setErr] = useState('')
  const groups = muscles(data.exercises)
  const count = exercise ? data.sets.filter((s) => s.exercise_id === exercise.id).length : 0

  async function save() {
    const n = name.trim().replace(/\s+/g, ' ')
    const st = Number(step.replace(',', '.'))
    if (!n) return setErr('Ponle un nombre.')
    if (n.length > 60) return setErr('El nombre es demasiado largo (máximo 60).')
    if (muscle.trim().length > 30) return setErr('El grupo es demasiado largo (máximo 30).')
    if (data.exercises.some((e) => e.id !== exercise?.id && e.name.toLowerCase() === n.toLowerCase())) return setErr('Ya tienes un ejercicio con ese nombre.')
    if (mode !== 'reps' && !(st > 0 && st <= 50)) return setErr('El salto de peso tiene que estar entre 0,5 y 50 kg.')
    const row = { name: n, muscle: muscle.trim(), mode, step: mode === 'reps' ? 1 : Math.round(st * 100) / 100 }
    let created: Exercise | undefined
    const ok = await run(async () => {
      if (exercise) await db.update('exercises', exercise.id, row)
      else created = (await db.insert('exercises', [{ ...row, archived: false }]))[0]
    })
    if (ok) onDone(created)
    else setErr('No se ha podido guardar. Inténtalo de nuevo.')
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="ex-name">Nombre</label>
        <input id="ex-name" className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Press banca" />
      </div>
      <div>
        <label className="label" htmlFor="ex-muscle">Grupo muscular</label>
        <input id="ex-muscle" className="input" value={muscle} maxLength={30} list="ex-muscles" onChange={(e) => setMuscle(e.target.value)} placeholder="Pecho" />
        <datalist id="ex-muscles">
          {groups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        {groups.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {groups.map((g) => (
              <button key={g} type="button" className={`chip ${muscle === g ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setMuscle(g)}>
                {g}
              </button>
            ))}
          </div>
        )}
      </div>
      <div>
        <span className="label">Tipo</span>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-sm dark:bg-slate-800">
          {MODES.map((m) => (
            <button key={m.id} type="button" className={`rounded-lg px-2 py-1.5 font-medium ${mode === m.id ? 'bg-white shadow-xs dark:bg-slate-700' : 'muted'}`} onClick={() => setMode(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs muted">{MODES.find((m) => m.id === mode)!.hint}</p>
      </div>
      {mode !== 'reps' && (
        <div>
          <label className="label" htmlFor="ex-step">Salto de los botones − / + (kg)</label>
          <input id="ex-step" className="input" inputMode="decimal" value={step} onChange={(e) => setStep(e.target.value)} />
        </div>
      )}
      {err && <p className="text-sm text-rose-600 dark:text-rose-400">{friendly(err)}</p>}
      <button className="btn-primary w-full" onClick={save}>
        {exercise ? 'Guardar' : 'Crear ejercicio'}
      </button>
      {exercise && (
        <div className="flex items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button className="btn-ghost flex-1" onClick={() => run(() => db.update('exercises', exercise.id, { archived: !exercise.archived })).then(() => onDone())}>
            {exercise.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />} {exercise.archived ? 'Recuperar' : 'Archivar'}
          </button>
          <DeleteButton label={`Borrar ${exercise.name}`} onConfirm={() => run(() => db.remove('exercises', exercise.id)).then(() => onDone())} />
        </div>
      )}
      {exercise && (
        <p className="text-xs muted">
          Archivar lo quita de la lista al entrenar pero guarda su historial.{count > 0 && ` Borrar elimina también sus ${count} series.`}
        </p>
      )}
    </div>
  )
}
