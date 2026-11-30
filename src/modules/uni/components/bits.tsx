import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { dateLabel, daysBetween, relDays, urgency, type Urgency } from '../calc'
import type { Subject, Task } from '../types'

export function SubjectTag({ subject, className = '' }: { subject?: Subject | null; className?: string }) {
  if (!subject) return <span className={`text-xs font-medium muted ${className}`}>General</span>
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 text-xs font-medium muted ${className}`}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: subject.color }} />
      <span className="truncate">{subject.name}</span>
    </span>
  )
}

const PILL: Record<Urgency, string> = {
  late: 'bg-rose-600 text-white',
  urgent: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  soon: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  later: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}

/** Cuántos días faltan, con color según lo urgente que es */
export function DaysPill({ days, done }: { days: number; done?: boolean }) {
  if (done) return <span className="chip bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">Hecho</span>
  const label = days < 0 ? `${-days} d tarde` : days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `${days} d`
  return <span className={`chip shrink-0 px-2 py-0.5 text-xs tabular-nums ${PILL[urgency(days)]}`}>{label}</span>
}

/** Casilla grande y redonda para marcar hecho con un toque */
export function DoneBox({ done, onToggle, label }: { done: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-pressed={done}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition ${done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 hover:border-emerald-500 dark:border-slate-600'}`}
    >
      {done && <Check size={16} strokeWidth={3} />}
    </button>
  )
}

/** Una entrega o examen en una lista: casilla, asignatura, título y días que faltan. Tocarla abre el detalle. */
export function TaskRow({ task, subject, today, onToggle, onOpen, showDate = true }: { task: Task; subject?: Subject | null; today: string; onToggle: () => void; onOpen: () => void; showDate?: boolean }) {
  const days = daysBetween(today, task.due_date)
  const exam = task.kind === 'examen'
  return (
    <div className={`flex items-center gap-3 rounded-xl px-1 py-2 ${task.done ? 'opacity-60' : ''}`}>
      {exam ? (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white" style={{ background: subject?.color ?? '#64748b' }} title="Examen">
          EX
        </span>
      ) : (
        <DoneBox done={task.done} onToggle={onToggle} label={task.done ? `Marcar ${task.title} como pendiente` : `Marcar ${task.title} como entregada`} />
      )}
      <button className="min-w-0 flex-1 text-left" onClick={onOpen}>
        {/* en un examen lo que buscas es la asignatura; en una entrega, qué hay que entregar */}
        <div className={`truncate font-medium ${task.done ? 'line-through' : ''}`}>{exam && subject ? subject.name : task.title}</div>
        <div className="flex min-w-0 items-center gap-1.5">
          {exam && subject ? <span className="max-w-[60%] shrink-0 truncate text-xs muted">{task.title}</span> : <SubjectTag subject={subject} className="max-w-[60%] shrink-0" />}
          {showDate && <span className="shrink-0 text-xs muted">· {dateLabel(task.due_date)}</span>}
          {task.category && <span className="truncate text-xs muted">· {task.category}</span>}
        </div>
      </button>
      <DaysPill days={days} done={task.done} />
    </div>
  )
}

export function ErrorBanner({ error, onClose }: { error: string | null; onClose: () => void }) {
  if (!error) return null
  return (
    <div className="mb-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" role="alert">
      <span className="flex-1">{friendly(error)}</span>
      <button onClick={onClose} aria-label="Cerrar aviso">
        <X size={16} />
      </button>
    </div>
  )
}

/** Mensajes de la base de datos que el usuario puede entender */
export function friendly(msg: string): string {
  if (/uni_subjects_user_name|duplicate key.*name/i.test(msg)) return 'Ya tienes una asignatura con ese nombre.'
  if (/end_time|check constraint.*classes/i.test(msg)) return 'La hora de fin tiene que ser posterior a la de inicio.'
  if (/fetch|network/i.test(msg)) return 'Sin conexión. Inténtalo de nuevo.'
  return msg
}

export function Toast({ text, action }: { text: string | null; action?: { label: string; onClick: () => void } | null }) {
  if (!text) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4 md:bottom-8" role="status">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-white dark:text-slate-900">
        {text}
        {action && (
          <button className="font-semibold text-indigo-300 dark:text-indigo-600" onClick={action.onClick}>
            {action.label}
          </button>
        )}
      </div>
    </div>
  )
}

export function useToast() {
  const [state, setState] = useState<{ text: string; action?: { label: string; onClick: () => void } } | null>(null)
  useEffect(() => {
    if (!state) return
    const t = setTimeout(() => setState(null), 4000)
    return () => clearTimeout(t)
  }, [state])
  return {
    toast: state,
    show: (text: string, action?: { label: string; onClick: () => void }) => setState({ text, action }),
    hide: () => setState(null),
  }
}

/** Lo dice en palabras: "mañana (jue 26 nov)" */
export const whenText = (today: string, iso: string) => `${relDays(daysBetween(today, iso))} · ${dateLabel(iso)}`
