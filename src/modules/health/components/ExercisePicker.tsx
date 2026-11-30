import { useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { muscles, recentExercises } from '../calc'
import { useStore } from '../store'
import type { Exercise } from '../types'
import { ExerciseForm } from './ExerciseForm'
import { MuscleTag, muscleColor } from './bits'

/** Elegir ejercicio para el entreno: los últimos usados arriba, filtro por grupo y buscador */
export function ExercisePicker({ exclude, onPick }: { exclude: string[]; onPick: (e: Exercise) => void }) {
  const { data } = useStore()
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const all = useMemo(() => recentExercises(data.exercises, data.sessions, data.sets), [data])
  const groups = muscles(data.exercises)

  if (creating) return <ExerciseForm onDone={(e) => (e ? onPick(e) : setCreating(false))} />

  const query = q.trim().toLowerCase()
  const list = all.filter((e) => !exclude.includes(e.id) && (!group || e.muscle === group) && (!query || e.name.toLowerCase().includes(query)))

  return (
    <div className="space-y-3">
      {all.length > 6 && (
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 muted" />
          <input className="input pl-9" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" />
        </div>
      )}
      {groups.length > 1 && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <button className={`chip ${!group ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setGroup(null)}>
            Todos
          </button>
          {groups.map((g) => (
            <button key={g} className={`chip inline-flex items-center gap-1.5 ${group === g ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setGroup(group === g ? null : g)}>
              <span className="h-2 w-2 rounded-full" style={{ background: muscleColor(g) }} /> {g}
            </button>
          ))}
        </div>
      )}
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {list.map((e) => (
          <button key={e.id} className="flex w-full items-center justify-between gap-2 py-3 text-left" onClick={() => onPick(e)}>
            <span className="font-medium">{e.name}</span>
            <MuscleTag muscle={e.muscle} />
          </button>
        ))}
        {!list.length && <p className="py-3 text-sm muted">{all.length ? 'No hay ninguno con ese filtro.' : 'Aún no tienes ejercicios.'}</p>}
      </div>
      <button className="btn-ghost w-full" onClick={() => setCreating(true)}>
        <Plus size={18} /> Nuevo ejercicio
      </button>
    </div>
  )
}
