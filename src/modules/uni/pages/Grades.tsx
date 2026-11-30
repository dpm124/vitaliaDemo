import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { parseAmount } from '../../../core/format'
import { Empty, PageHeader, Progress } from '../../../core/ui'
import { fmtGrade, gradeSummary } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import type { GradePart, Subject } from '../types'
import { ErrorBanner } from '../components/bits'

const PRESETS = ['Examen', 'Laboratorio', 'Trabajo', 'Participación', 'Parcial']

/** Ponderaciones y notas: cuánto vale cada parte, qué llevas y qué te falta para aprobar */
export function GradesPage() {
  const { data, error, clearError } = useStore()
  const subjects = data.subjects.filter((s) => !s.archived)
  return (
    <div className="space-y-4">
      <PageHeader title="Notas" />
      <ErrorBanner error={error} onClose={clearError} />
      {!subjects.length && (
        <Empty>
          Crea tus asignaturas en <Link className="font-medium text-indigo-600 dark:text-indigo-400" to="/uni/ajustes">Ajustes</Link>.
        </Empty>
      )}
      {subjects.map((s) => (
        <SubjectGrades key={s.id} subject={s} />
      ))}
      {subjects.length > 0 && <p className="text-center text-xs muted">Notas sobre 10. Aprobado desde {fmtGrade(data.settings.pass_mark)} (se cambia en Ajustes).</p>}
    </div>
  )
}

function SubjectGrades({ subject }: { subject: Subject }) {
  const { data, run } = useStore()
  const parts = data.grade_parts.filter((p) => p.subject_id === subject.id).sort((a, b) => a.position - b.position)
  const pass = data.settings.pass_mark
  const g = gradeSummary(parts, pass)
  const [adding, setAdding] = useState(false)
  const unused = PRESETS.filter((n) => !parts.some((p) => p.name.toLowerCase() === n.toLowerCase()))

  /** La parte nueva se lleva lo que falta hasta 100 %; si ya suman 100, le quita 10 a la que más pesa para que sigan sumando 100 */
  async function add(name: string) {
    const left = Math.round((100 - g.totalWeight) * 100) / 100
    const biggest = [...parts].sort((a, b) => b.weight - a.weight)[0]
    const steal = left <= 0 && biggest && biggest.weight > 10
    await run(async () => {
      if (steal) await db.update('grade_parts', biggest.id, { weight: biggest.weight - 10 })
      await db.insert('grade_parts', [{ subject_id: subject.id, name, weight: left > 0 ? left : 10, grade: null, position: (parts.at(-1)?.position ?? 0) + 1 }])
    })
    setAdding(false)
  }

  let status: { text: string; tone: string }
  if (!parts.length) status = { text: 'Añade cómo se evalúa', tone: 'muted' }
  else if (g.needed == null) status = g.earned >= pass ? { text: 'Aprobada', tone: 'text-emerald-600 dark:text-emerald-400' } : { text: 'Suspensa', tone: 'text-rose-600 dark:text-rose-400' }
  else if (g.passed) status = { text: 'Aprobado asegurado', tone: 'text-emerald-600 dark:text-emerald-400' }
  else if (g.impossible) status = { text: `No llega al ${fmtGrade(pass)} ni con un 10 en lo que falta`, tone: 'text-rose-600 dark:text-rose-400' }
  else if (g.gradedWeight === 0) status = { text: `Necesitas un ${fmtGrade(pass)} de media`, tone: 'muted' }
  else status = { text: `Necesitas un ${fmtGrade(g.needed)} de media en lo que falta`, tone: g.needed > 7 ? 'text-amber-600 dark:text-amber-400' : 'muted' }

  return (
    <section className="card relative overflow-hidden">
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: subject.color }} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{subject.name}</h2>
          <p className={`text-sm ${status.tone}`}>{status.text}</p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold tabular-nums">{parts.length && g.gradedWeight > 0 ? fmtGrade(g.earned) : '–'}</div>
          <div className="text-[11px] muted">{g.gradedWeight > 0 && g.gradedWeight < 100 ? `de ${fmtGrade(g.gradedWeight / 10)} posibles` : 'sobre 10'}</div>
        </div>
      </div>

      {parts.length > 0 && (
        <div className="mt-3">
          <Progress value={g.earned} max={10} color={subject.color} />
          <div className="mt-1 flex justify-between text-[11px] muted">
            <span>Evaluado {fmtGrade(g.gradedWeight)} %</span>
            {g.totalWeight !== 100 && <span className="font-medium text-amber-600 dark:text-amber-400">Los pesos suman {fmtGrade(g.totalWeight)} %</span>}
          </div>
        </div>
      )}

      {parts.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-[1fr_4.5rem_4.5rem_2rem] gap-2 text-[11px] font-medium uppercase tracking-wide muted">
            <span>Parte</span>
            <span className="text-center">Peso %</span>
            <span className="text-center">Nota</span>
            <span />
          </div>
          {parts.map((p) => (
            <PartRow key={`${p.id}:${p.name}:${p.weight}:${p.grade}`} part={p} />
          ))}
        </div>
      )}

      {adding ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {unused.map((n) => (
            <button key={n} className="chip bg-slate-100 dark:bg-slate-800" onClick={() => add(n)}>
              {n}
            </button>
          ))}
          <button className="chip bg-slate-100 dark:bg-slate-800" onClick={() => add('Otra parte')}>
            Otra
          </button>
          <button className="chip muted" onClick={() => setAdding(false)}>
            Cancelar
          </button>
        </div>
      ) : (
        <button className="mt-3 flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setAdding(true)}>
          <Plus size={16} /> Añadir parte
        </button>
      )}
    </section>
  )
}

/** Una parte de la evaluación: se edita en el sitio y se guarda al salir de cada casilla */
function PartRow({ part }: { part: GradePart }) {
  const { run } = useStore()
  const [name, setName] = useState(part.name)
  const [weight, setWeight] = useState(fmtGrade(part.weight))
  const [grade, setGrade] = useState(part.grade == null ? '' : fmtGrade(part.grade))
  const [bad, setBad] = useState<string | null>(null)

  function save(patch: Partial<GradePart>) {
    setBad(null)
    run(() => db.update('grade_parts', part.id, patch))
  }

  return (
    <div className="grid grid-cols-[1fr_4.5rem_4.5rem_2rem] items-center gap-2">
      <input
        className="input py-2 text-sm"
        value={name}
        maxLength={40}
        aria-label="Nombre de la parte"
        onChange={(e) => setName(e.target.value)}
        onBlur={() => (name.trim() && name.trim() !== part.name ? save({ name: name.trim() }) : setName(part.name))}
      />
      <input
        className={`input py-2 text-center text-sm tabular-nums ${bad === 'w' ? 'ring-2 ring-rose-500' : ''}`}
        inputMode="decimal"
        value={weight}
        aria-label={`Peso de ${part.name} en %`}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setWeight(e.target.value)}
        onBlur={() => {
          const n = parseAmount(weight.replaceAll('%', ''))
          if (!(n > 0 && n <= 100)) return setBad('w')
          if (n !== part.weight) save({ weight: Math.round(n * 100) / 100 })
        }}
      />
      <input
        className={`input py-2 text-center text-sm tabular-nums ${bad === 'g' ? 'ring-2 ring-rose-500' : ''}`}
        inputMode="decimal"
        value={grade}
        placeholder="–"
        aria-label={`Nota de ${part.name}`}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setGrade(e.target.value)}
        onBlur={() => {
          if (grade.trim() === '') return part.grade != null && save({ grade: null })
          const n = parseAmount(grade)
          if (!(n >= 0 && n <= 10)) return setBad('g')
          if (n !== part.grade) save({ grade: Math.round(n * 100) / 100 })
        }}
      />
      <button className="flex h-8 w-8 items-center justify-center rounded-full muted hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => run(() => db.remove('grade_parts', part.id))} aria-label={`Quitar ${part.name}`}>
        <X size={16} />
      </button>
    </div>
  )
}
