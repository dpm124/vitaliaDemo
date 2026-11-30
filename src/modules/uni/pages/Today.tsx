import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, ChevronRight, Clock, ListChecks, Plus } from 'lucide-react'
import { today as todayIso } from '../../../core/format'
import { Empty, Sheet } from '../../../core/ui'
import { addDays, classesOn, dateLabel, daysBetween, hhmm, pending, subjectMap, upcomingExams, urgency, WEEKDAYS, weekday } from '../calc'
import { useStore } from '../store'
import type { Task } from '../types'
import { ErrorBanner, TaskRow, Toast } from '../components/bits'
import { PlanList } from '../components/PlanList'
import { TaskForm } from '../components/TaskForm'
import { useTaskToggle } from '../components/useTaskToggle'

const nowHHMM = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function TodayPage() {
  const { data, error, clearError } = useStore()
  const today = todayIso()
  const byId = subjectMap(data.subjects)
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const { toggle, toast } = useTaskToggle()

  const exams = upcomingExams(data.tasks, today)
  const todo = pending(data.tasks, today).filter((t) => t.kind === 'entrega')
  const late = todo.filter((t) => t.due_date < today)
  const near = todo.filter((t) => t.due_date >= today && urgency(daysBetween(today, t.due_date)) !== 'later')
  const later = todo.length - late.length - near.length

  if (!data.subjects.length)
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Uni</h1>
        <Empty>
          Aún no tienes asignaturas. Créalas en <Link className="font-medium text-indigo-600 dark:text-indigo-400" to="/uni/ajustes">Ajustes</Link> o importa tu Google Sheet desde allí.
        </Empty>
      </div>
    )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hoy</h1>
          <p className="text-sm muted">{dateLabel(today)}</p>
        </div>
        <button className="btn-primary" onClick={() => setEditing('new')}>
          <Plus size={18} /> Añadir
        </button>
      </div>
      <ErrorBanner error={error} onClose={clearError} />

      {/* Cuenta atrás de exámenes */}
      {exams.length > 0 && (
        <section aria-label="Próximos exámenes">
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {exams.map((e) => {
              const d = daysBetween(today, e.due_date)
              const s = e.subject_id ? byId.get(e.subject_id) : null
              const u = urgency(d)
              return (
                <button key={e.id} onClick={() => setEditing(e)} className="card relative w-36 shrink-0 snap-start overflow-hidden text-left">
                  <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: s?.color ?? '#64748b' }} />
                  <div className="text-xs font-medium muted">Examen</div>
                  <div className={`mt-1 text-3xl font-bold tabular-nums ${u === 'urgent' ? 'text-rose-600 dark:text-rose-400' : u === 'soon' ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                    {d === 0 ? 'Hoy' : d}
                    {d > 0 && <span className="ml-1 text-sm font-medium muted">{d === 1 ? 'día' : 'días'}</span>}
                  </div>
                  <div className="mt-1 truncate text-sm font-semibold">{s?.name ?? e.title}</div>
                  <div className="truncate text-xs muted">{dateLabel(e.due_date)}{e.title && s ? ` · ${e.title}` : ''}</div>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Entregas pendientes */}
      <section className="card">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarClock size={18} /> Entregas pendientes
          </h2>
          <Link to="/uni/calendario?vista=lista" className="flex items-center text-sm font-medium text-indigo-600 dark:text-indigo-400">
            Todas <ChevronRight size={16} />
          </Link>
        </div>
        {late.length > 0 && (
          <>
            <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">Atrasadas</div>
            {late.map((t) => (
              <TaskRow key={t.id} task={t} subject={t.subject_id ? byId.get(t.subject_id) : null} today={today} onToggle={() => toggle(t)} onOpen={() => setEditing(t)} />
            ))}
          </>
        )}
        {near.length > 0 && (
          <>
            <div className="mt-2 text-xs font-semibold uppercase tracking-wide muted">Próximas 2 semanas</div>
            {near.map((t) => (
              <TaskRow key={t.id} task={t} subject={t.subject_id ? byId.get(t.subject_id) : null} today={today} onToggle={() => toggle(t)} onOpen={() => setEditing(t)} />
            ))}
          </>
        )}
        {!late.length && !near.length && <p className="py-2 text-sm muted">Nada en las próximas 2 semanas. 🎉</p>}
        {later > 0 && <p className="mt-1 text-sm muted">Y {later} más adelante.</p>}
      </section>

      <ClassesCard today={today} />

      <section className="card">
        <h2 className="mb-1 flex items-center gap-2 font-semibold">
          <ListChecks size={18} /> Plan de estudio de hoy
        </h2>
        <PlanList date={today} />
      </section>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Nueva entrega o examen' : editing?.kind === 'examen' ? 'Examen' : 'Entrega'}>
        {editing !== null && <TaskForm key={editing === 'new' ? 'new' : editing.id} task={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Sheet>
      <Toast text={toast?.text ?? null} action={toast?.action} />
    </div>
  )
}

/** Las clases de hoy (o del próximo día con clase), marcando la que está en curso */
function ClassesCard({ today }: { today: string }) {
  const { data } = useStore()
  const byId = subjectMap(data.subjects)
  if (!data.classes.length) return null
  let day = today
  let list = classesOn(data.classes, weekday(day))
  const now = nowHHMM()
  const finished = list.length > 0 && list.every((c) => hhmm(c.end_time) <= now)
  if (!list.length || finished) {
    for (let i = 1; i <= 7; i++) {
      const d = addDays(today, i)
      const l = classesOn(data.classes, weekday(d))
      if (l.length) {
        day = d
        list = l
        break
      }
    }
  }
  const isToday = day === today
  const title = isToday ? 'Clases de hoy' : day === addDays(today, 1) ? 'Clases de mañana' : `Clases del ${WEEKDAYS[weekday(day) - 1].toLowerCase()}`
  return (
    <section className="card">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold">
          <Clock size={18} /> {title}
        </h2>
        <Link to="/uni/horario" className="flex items-center text-sm font-medium text-indigo-600 dark:text-indigo-400">
          Horario <ChevronRight size={16} />
        </Link>
      </div>
      <div className="space-y-2">
        {list.map((c) => {
          const s = byId.get(c.subject_id)
          const live = isToday && hhmm(c.start_time) <= now && now < hhmm(c.end_time)
          const past = isToday && hhmm(c.end_time) <= now
          return (
            <div key={c.id} className={`flex items-center gap-3 rounded-xl p-2 ${live ? 'bg-indigo-50 ring-1 ring-indigo-200 dark:bg-indigo-950/40 dark:ring-indigo-900' : ''} ${past ? 'opacity-50' : ''}`}>
              <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: s?.color }} />
              <div className="w-24 shrink-0 text-sm tabular-nums muted">
                {hhmm(c.start_time)}–{hhmm(c.end_time)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{s?.name}</div>
                <div className="text-xs muted">
                  {c.kind === 'lab' ? 'Laboratorio' : 'Teoría'}
                  {c.room && ` · ${c.room}`}
                  {live && <span className="font-semibold text-indigo-600 dark:text-indigo-400"> · Ahora</span>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
