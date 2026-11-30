import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, ListChecks, Plus } from 'lucide-react'
import { addMonths, today as todayIso } from '../../../core/format'
import { Empty, Sheet } from '../../../core/ui'
import { dateLabel, isOpen, monthGrid, MONTHS_LONG, planOn, subjectMap, WD_SHORT } from '../calc'
import { useStore } from '../store'
import type { Task } from '../types'
import { ErrorBanner, TaskRow, Toast } from '../components/bits'
import { PlanList } from '../components/PlanList'
import { TaskForm } from '../components/TaskForm'
import { useTaskToggle } from '../components/useTaskToggle'

export function CalendarPage() {
  const { error, clearError } = useStore()
  const [params, setParams] = useSearchParams()
  const list = params.get('vista') === 'lista'
  const today = todayIso()
  const [editing, setEditing] = useState<Task | { new: string } | null>(null)
  const { toggle, toast } = useTaskToggle()

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Calendario</h1>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm dark:bg-slate-800">
          {[
            ['Mes', false],
            ['Lista', true],
          ].map(([label, v]) => (
            <button key={String(label)} className={`rounded-lg px-3 py-1.5 font-medium ${list === v ? 'bg-white shadow-xs dark:bg-slate-900' : 'muted'}`} onClick={() => setParams(v ? { vista: 'lista' } : {}, { replace: true })}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <ErrorBanner error={error} onClose={clearError} />

      {list ? <ListView today={today} onOpen={setEditing} onToggle={toggle} /> : <MonthView today={today} onOpen={setEditing} onToggle={toggle} />}

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing && 'new' in editing ? 'Nueva entrega o examen' : (editing as Task | null)?.kind === 'examen' ? 'Examen' : 'Entrega'}>
        {editing !== null &&
          ('new' in editing ? (
            <TaskForm key={`new-${editing.new}`} initial={{ due_date: editing.new }} onDone={() => setEditing(null)} />
          ) : (
            <TaskForm key={editing.id} task={editing} onDone={() => setEditing(null)} />
          ))}
      </Sheet>
      <Toast text={toast?.text ?? null} action={toast?.action} />
    </div>
  )
}

type ViewProps = { today: string; onOpen: (t: Task | { new: string }) => void; onToggle: (t: Task) => void }

function MonthView({ today, onOpen, onToggle }: ViewProps) {
  const { data } = useStore()
  const byId = subjectMap(data.subjects)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [selected, setSelected] = useState(today)
  const cells = monthGrid(month)
  const [y, m] = month.split('-').map(Number)

  const tasksByDay = new Map<string, Task[]>()
  for (const t of data.tasks) tasksByDay.set(t.due_date, [...(tasksByDay.get(t.due_date) ?? []), t])
  const planDays = new Set(data.plan.map((p) => p.date))
  const dayTasks = (tasksByDay.get(selected) ?? []).sort((a, b) => b.kind.localeCompare(a.kind))

  return (
    <>
      <div className="card p-3">
        <div className="mb-2 flex items-center justify-between">
          <button className="btn-ghost p-2" onClick={() => setMonth(addMonths(month, -1))} aria-label="Mes anterior">
            <ChevronLeft size={18} />
          </button>
          <button className="font-semibold capitalize" onClick={() => (setMonth(today.slice(0, 7)), setSelected(today))}>
            {MONTHS_LONG[m - 1]} {y}
          </button>
          <button className="btn-ghost p-2" onClick={() => setMonth(addMonths(month, 1))} aria-label="Mes siguiente">
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold muted">
          {WD_SHORT.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((d) => {
            const inMonth = d.slice(0, 7) === month
            const ts = tasksByDay.get(d) ?? []
            const exam = ts.find((t) => t.kind === 'examen')
            const examColor = exam?.subject_id ? byId.get(exam.subject_id)?.color : exam ? '#64748b' : undefined
            const sel = d === selected
            return (
              <button
                key={d}
                onClick={() => setSelected(d)}
                aria-label={dateLabel(d)}
                aria-pressed={sel}
                className={`relative flex aspect-square flex-col items-center justify-start rounded-lg pt-1 text-sm transition ${inMonth ? '' : 'opacity-30'} ${sel ? 'ring-2 ring-indigo-500' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                style={examColor ? { background: `${examColor}22` } : undefined}
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full tabular-nums ${d === today ? 'bg-indigo-600 font-bold text-white' : exam ? 'font-bold' : ''}`}>{Number(d.slice(8))}</span>
                <span className="mt-0.5 flex flex-wrap justify-center gap-0.5">
                  {ts.slice(0, 3).map((t) => (
                    <span
                      key={t.id}
                      className={t.kind === 'examen' ? 'h-1.5 w-3 rounded-sm' : 'h-1.5 w-1.5 rounded-full'}
                      style={{ background: t.subject_id ? byId.get(t.subject_id)?.color : '#64748b', opacity: isOpen(t, today) ? 1 : 0.35 }}
                    />
                  ))}
                  {!ts.length && planDays.has(d) && <span className="h-1 w-1 rounded-full bg-slate-400" />}
                </span>
              </button>
            )
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] muted">
          <span className="flex items-center gap-1"><span className="h-1.5 w-3 rounded-sm bg-slate-500" /> Examen</span>
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-slate-500" /> Entrega</span>
          <span className="flex items-center gap-1"><span className="h-1 w-1 rounded-full bg-slate-400" /> Solo plan de estudio</span>
        </div>
      </div>

      <section className="card space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold capitalize">{dateLabel(selected)}</h2>
          <button className="flex items-center gap-1 text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => onOpen({ new: selected })}>
            <Plus size={16} /> Entrega o examen
          </button>
        </div>
        {dayTasks.map((t) => (
          <TaskRow key={t.id} task={t} subject={t.subject_id ? byId.get(t.subject_id) : null} today={today} onToggle={() => onToggle(t)} onOpen={() => onOpen(t)} showDate={false} />
        ))}
        <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold muted">
            <ListChecks size={16} /> Plan de estudio {planOn(data.plan, selected).length > 0 && `(${planOn(data.plan, selected).filter((p) => p.done).length}/${planOn(data.plan, selected).length})`}
          </div>
          <PlanList key={selected} date={selected} />
        </div>
      </section>
    </>
  )
}

function ListView({ today, onOpen, onToggle }: ViewProps) {
  const { data } = useStore()
  const byId = subjectMap(data.subjects)
  const [showDone, setShowDone] = useState(false)
  const [subject, setSubject] = useState<string | null>(null)
  const rows = data.tasks
    .filter((t) => (showDone || isOpen(t, today)) && (!subject || t.subject_id === subject))
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
  const groups = new Map<string, Task[]>()
  for (const t of rows) groups.set(t.due_date.slice(0, 7), [...(groups.get(t.due_date.slice(0, 7)) ?? []), t])

  return (
    <>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
        <button className={`chip ${!subject ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setSubject(null)}>
          Todas
        </button>
        {data.subjects
          .filter((s) => !s.archived)
          .map((s) => (
            <button key={s.id} className={`chip ${subject === s.id ? 'text-white' : 'bg-slate-100 dark:bg-slate-800'}`} style={subject === s.id ? { background: s.color } : undefined} onClick={() => setSubject(subject === s.id ? null : s.id)}>
              {s.name}
            </button>
          ))}
      </div>
      <label className="flex items-center gap-2 text-sm muted">
        <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Ver también lo hecho
      </label>
      {!rows.length && <Empty>{showDone ? 'No hay nada.' : 'Nada pendiente. 🎉'}</Empty>}
      {[...groups].map(([ym, ts]) => {
        const [y, m] = ym.split('-').map(Number)
        return (
          <section key={ym} className="card">
            <h2 className="mb-1 font-semibold capitalize">
              {MONTHS_LONG[m - 1]} {y}
            </h2>
            {ts.map((t) => (
              <TaskRow key={t.id} task={t} subject={t.subject_id ? byId.get(t.subject_id) : null} today={today} onToggle={() => onToggle(t)} onOpen={() => onOpen(t)} />
            ))}
          </section>
        )
      })}
    </>
  )
}
