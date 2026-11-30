import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { DeleteButton, Empty, PageHeader, Sheet } from '../../../core/ui'
import { today } from '../../../core/format'
import { hhmm, scheduleDays, shortName, subjectMap, timeSlots, WEEKDAYS, weekday } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import type { ClassKind, ClassSlot } from '../types'
import { ErrorBanner } from '../components/bits'

/** Horario semanal: una tabla de un vistazo, con el día de hoy resaltado */
export function SchedulePage() {
  const { data, error, clearError } = useStore()
  const [editing, setEditing] = useState<ClassSlot | Partial<ClassSlot> | null>(null)
  const [edit, setEdit] = useState(false)
  const byId = subjectMap(data.subjects)
  const days = scheduleDays(data.classes)
  const slots = timeSlots(data.classes)
  const wdToday = weekday(today())

  return (
    <div className="space-y-4">
      <PageHeader
        title="Horario"
        right={
          <button className={edit ? 'btn-primary' : 'btn-ghost'} onClick={() => setEdit(!edit)}>
            <Pencil size={16} /> {edit ? 'Listo' : 'Editar'}
          </button>
        }
      />
      <ErrorBanner error={error} onClose={clearError} />
      {!data.subjects.length ? (
        <Empty>Primero crea tus asignaturas en Ajustes.</Empty>
      ) : !slots.length ? (
        <Empty>
          Aún no hay clases.{' '}
          <button className="font-medium text-indigo-600 dark:text-indigo-400" onClick={() => setEditing({ weekday: 1, start_time: '08:30', end_time: '10:00', kind: 'teoria' })}>
            Añadir una
          </button>
        </Empty>
      ) : (
        <div className="card overflow-x-auto p-2">
          <table className="w-full table-fixed border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="w-12" />
                {days.map((d) => (
                  <th key={d} className={`rounded-lg py-1 font-semibold ${d === wdToday ? 'bg-indigo-600 text-white' : 'muted'}`}>
                    {WEEKDAYS[d - 1].slice(0, 3)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slots.map((s) => (
                <tr key={`${s.start}-${s.end}`}>
                  <td className="pr-1 text-right align-top text-[10px] leading-tight tabular-nums muted">
                    {s.start}
                    <br />
                    {s.end}
                  </td>
                  {days.map((d) => {
                    const c = data.classes.find((x) => x.weekday === d && hhmm(x.start_time) === s.start && hhmm(x.end_time) === s.end)
                    const sub = c ? byId.get(c.subject_id) : null
                    if (!c || !sub)
                      return (
                        <td key={d} className="h-12">
                          {edit && (
                            <button className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-slate-300 muted dark:border-slate-700" onClick={() => setEditing({ weekday: d, start_time: s.start, end_time: s.end, kind: 'teoria' })} aria-label={`Añadir clase el ${WEEKDAYS[d - 1]} a las ${s.start}`}>
                              <Plus size={14} />
                            </button>
                          )}
                        </td>
                      )
                    return (
                      <td key={d} className="h-12 p-0">
                        <button
                          className={`flex h-full w-full flex-col justify-center rounded-lg px-1 py-1 text-left text-[11px] leading-tight text-white ${d === wdToday ? 'ring-2 ring-indigo-400' : ''}`}
                          style={{ background: sub.color }}
                          onClick={() => edit && setEditing(c)}
                          aria-label={`${sub.name}, ${WEEKDAYS[d - 1]} ${s.start}`}
                        >
                          <span className="line-clamp-2 font-semibold">{shortName(sub.name)}</span>
                          {(c.kind === 'lab' || c.room) && <span className="truncate text-[10px] opacity-90">{[c.kind === 'lab' ? 'Lab' : '', c.room].filter(Boolean).join(' · ')}</span>}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && slots.length > 0 && (
        <button className="btn-ghost w-full" onClick={() => setEditing({ weekday: wdToday <= 5 ? wdToday : 1, start_time: '08:30', end_time: '10:00', kind: 'teoria' })}>
          <Plus size={18} /> Clase en otra franja
        </button>
      )}
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing && 'id' in editing ? 'Clase' : 'Nueva clase'}>
        {editing && <ClassForm key={'id' in editing ? editing.id : 'new'} slot={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}

function ClassForm({ slot, onDone }: { slot: Partial<ClassSlot>; onDone: () => void }) {
  const { data, run } = useStore()
  const subjects = data.subjects.filter((s) => !s.archived || s.id === slot.subject_id)
  const [subjectId, setSubjectId] = useState(slot.subject_id ?? subjects[0]?.id ?? '')
  const [wd, setWd] = useState(slot.weekday ?? 1)
  const [start, setStart] = useState(hhmm(slot.start_time ?? '08:30'))
  const [end, setEnd] = useState(hhmm(slot.end_time ?? '10:00'))
  const [kind, setKind] = useState<ClassKind>(slot.kind ?? 'teoria')
  const [room, setRoom] = useState(slot.room ?? '')
  const [err, setErr] = useState('')

  async function save() {
    if (!subjectId) return setErr('Elige la asignatura.')
    if (end <= start) return setErr('La hora de fin tiene que ser posterior a la de inicio.')
    const row = { subject_id: subjectId, weekday: wd, start_time: start, end_time: end, kind, room: room.trim().slice(0, 40) }
    const ok = await run(() => (slot.id ? db.update('classes', slot.id, row) : db.insert('classes', [row])))
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      <div>
        <span className="label">Asignatura</span>
        <div className="flex flex-wrap gap-2">
          {subjects.map((s) => (
            <button key={s.id} className={`chip ring-1 ${subjectId === s.id ? 'text-white ring-transparent' : 'ring-slate-200 dark:ring-slate-700'}`} style={subjectId === s.id ? { background: s.color } : undefined} onClick={() => setSubjectId(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className="label">Día</span>
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((d, i) => (
            <button key={d} className={`rounded-lg py-2 text-sm font-medium ${wd === i + 1 ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setWd(i + 1)} aria-label={d}>
              {d.slice(0, 2)}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">Empieza</span>
          <input className="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          <span className="label">Acaba</span>
          <input className="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(['teoria', 'lab'] as const).map((k) => (
          <button key={k} className={`rounded-lg py-2 text-sm font-medium ${kind === k ? 'bg-white shadow-xs dark:bg-slate-900' : 'muted'}`} onClick={() => setKind(k)}>
            {k === 'lab' ? 'Laboratorio' : 'Teoría'}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="label">Aula (opcional)</span>
        <input className="input" value={room} maxLength={40} onChange={(e) => setRoom(e.target.value)} placeholder="1.05" />
      </label>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex gap-2">
        {slot.id && <DeleteButton onConfirm={() => run(() => db.remove('classes', slot.id!)).then((ok) => ok && onDone())} />}
        <button className="btn-primary flex-1" onClick={save}>
          Guardar
        </button>
      </div>
    </div>
  )
}
