import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonths, monthName, thisMonth, today } from '../../../core/format'
import { Empty, PageHeader } from '../../../core/ui'
import { dayLabel, exerciseOrder } from '../calc'
import { useStore } from '../store'
import { ErrorBanner, MuscleTag } from '../components/bits'

const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/** Calendario del mes (días entrenados, pastilla, insulina, creatina y agua) y los entrenos de ese mes */
export function HistoryPage() {
  const { data, error, clearError } = useStore()
  const nav = useNavigate()
  const now = today()
  const [month, setMonth] = useState(thisMonth())
  const goal = data.settings.water_goal

  const trained = useMemo(() => {
    const withSets = new Set(data.sets.map((s) => s.session_id))
    return new Map(data.sessions.filter((s) => withSets.has(s.id) || s.note).map((s) => [s.date, s]))
  }, [data.sessions, data.sets])
  const daily = new Map(data.daily.map((d) => [d.date, d]))
  const first = [...trained.keys(), ...daily.keys()].sort()[0]?.slice(0, 7) ?? month

  const [y, m] = month.split('-').map(Number)
  const days = new Date(y, m, 0).getDate()
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7 // lunes = 0
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]

  const sessions = [...trained.values()].filter((s) => s.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date))
  const exById = new Map(data.exercises.map((e) => [e.id, e]))

  return (
    <div className="space-y-4">
      <PageHeader title="Historial" />
      <ErrorBanner error={error} onClose={clearError} />

      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <button className="btn-ghost p-2" onClick={() => setMonth(addMonths(month, -1))} disabled={month <= first} aria-label="Mes anterior">
            <ChevronLeft size={20} />
          </button>
          <div className="font-semibold capitalize">{monthName(month)}</div>
          <button className="btn-ghost p-2" onClick={() => setMonth(addMonths(month, 1))} disabled={month >= thisMonth()} aria-label="Mes siguiente">
            <ChevronRight size={20} />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEK.map((d) => (
            <div key={d} className="pb-1 text-[11px] font-medium muted">
              {d}
            </div>
          ))}
          {cells.map((d, i) => {
            if (!d) return <div key={`x${i}`} />
            const s = trained.get(d)
            const dd = daily.get(d)
            const future = d > now
            return (
              <button
                key={d}
                disabled={future}
                onClick={() => nav(d === now ? '/salud' : `/salud?dia=${d}`)}
                className="flex flex-col items-center gap-0.5 rounded-lg py-1 disabled:opacity-30"
                aria-label={`${dayLabel(d)}${s ? ', entrenado' : ''}${dd?.pill ? ', pastilla' : ''}${dd?.insulin ? ', insulina' : ''}${dd?.creatine ? ', creatina' : ''}${dd && dd.water >= goal ? ', agua completa' : ''}`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-sm tabular-nums ${s ? 'bg-indigo-600 font-semibold text-white' : ''} ${d === now ? 'ring-2 ring-indigo-400' : ''}`}
                >
                  {Number(d.slice(8))}
                </span>
                <span className="flex h-1.5 gap-0.5">
                  {dd?.pill && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                  {dd?.insulin && <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />}
                  {dd?.creatine && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                  {dd && dd.water >= goal && <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />}
                </span>
              </button>
            )
          })}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs muted">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-indigo-600" /> Entreno</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Pastilla</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-violet-500" /> Insulina</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Creatina</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-sky-500" /> Agua completa</span>
        </div>
      </section>

      {!sessions.length && <Empty>Ningún entreno este mes. Toca un día del calendario para apuntar uno.</Empty>}
      {sessions.map((s) => {
        const sets = data.sets.filter((x) => x.session_id === s.id)
        const ids = exerciseOrder(sets)
        const groups = [...new Set(ids.map((id) => exById.get(id)?.muscle).filter(Boolean))] as string[]
        return (
          <Link key={s.id} to={s.date === now ? '/salud' : `/salud?dia=${s.date}`} className="card block space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold capitalize">{dayLabel(s.date)}</span>
              <span className="flex flex-wrap justify-end gap-2">
                {groups.map((g) => (
                  <MuscleTag key={g} muscle={g} />
                ))}
              </span>
            </div>
            <div className="text-sm muted">
              {ids.map((id) => exById.get(id)?.name ?? '?').join(' · ')}
            </div>
            {s.note && <div className="text-sm italic muted">“{s.note}”</div>}
          </Link>
        )
      })}
    </div>
  )
}
