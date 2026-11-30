import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDown, ArrowUp, Plus, Trophy } from 'lucide-react'
import { shortDate, today } from '../../../core/format'
import { Empty, PageHeader, Sheet } from '../../../core/ui'
import { dayLabel, history, metric, muscles, num, setText, summarize, unit, type Entry, type Summary } from '../calc'
import { useStore } from '../store'
import type { Exercise, Mode } from '../types'
import { ErrorBanner, MuscleTag, muscleColor } from '../components/bits'
import { WeightForm } from './Today'

const LINE = '#4f46e5'

interface Row {
  ex: Exercise
  entries: Entry[]
  sum: Summary
}

export function ProgressPage() {
  const { data, error, clearError } = useStore()
  const [group, setGroup] = useState<string | null>(null)
  const [open, setOpen] = useState<Row | null>(null)

  const rows = useMemo(() => {
    const out: Row[] = []
    for (const ex of data.exercises) {
      const entries = history(ex.id, ex.mode, data.sessions, data.sets)
      const sum = summarize(entries, ex.mode)
      if (sum && (!ex.archived || entries.length)) out.push({ ex, entries, sum })
    }
    return out.sort((a, b) => b.sum.lastDate.localeCompare(a.sum.lastDate) || a.ex.name.localeCompare(b.ex.name, 'es'))
  }, [data])
  const groups = muscles(rows.map((r) => r.ex).map((e) => ({ ...e, archived: false })))
  const shown = rows.filter((r) => !group || r.ex.muscle === group)

  return (
    <div className="space-y-4">
      <PageHeader title="Progreso" />
      <ErrorBanner error={error} onClose={clearError} />
      <BodyWeight />

      {groups.length > 1 && (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
          <button className={`chip ${!group ? 'bg-indigo-600 text-white' : 'bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'}`} onClick={() => setGroup(null)}>
            Todo
          </button>
          {groups.map((g) => (
            <button
              key={g}
              className={`chip inline-flex items-center gap-1.5 ${group === g ? 'bg-indigo-600 text-white' : 'bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800'}`}
              onClick={() => setGroup(group === g ? null : g)}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: muscleColor(g) }} /> {g}
            </button>
          ))}
        </div>
      )}

      {!rows.length && <Empty>Cuando guardes series en "Hoy", aquí verás cómo progresa cada ejercicio.</Empty>}
      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map((r) => (
          <button key={r.ex.id} className="card relative block w-full space-y-2 overflow-hidden text-left transition hover:ring-indigo-300 dark:hover:ring-indigo-800" onClick={() => setOpen(r)}>
            <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: muscleColor(r.ex.muscle) }} />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-semibold">{r.ex.name}</div>
                <MuscleTag muscle={r.ex.muscle} />
              </div>
              <div className="shrink-0 text-right">
                <div className="text-xl font-bold tabular-nums">
                  {value(r.ex.mode, r.sum.last)}
                </div>
                <Change mode={r.ex.mode} change={r.sum.change} count={r.sum.count} />
              </div>
            </div>
            <Spark entries={r.entries} mode={r.ex.mode} color={muscleColor(r.ex.muscle)} />
            <div className="flex items-center justify-between text-xs muted">
              <span className="inline-flex items-center gap-1">
                <Trophy size={13} className="text-amber-500" /> {value(r.ex.mode, r.sum.best)}
              </span>
              <span>
                {r.sum.count} {r.sum.count === 1 ? 'día' : 'días'} · último {shortDate(r.sum.lastDate)}
              </span>
            </div>
          </button>
        ))}
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.ex.name ?? ''}>
        {open && <Detail row={open} />}
      </Sheet>
    </div>
  )
}

/** "12 kg", "ayuda 40 kg", "15 reps" */
function value(mode: Mode, v: number) {
  if (mode === 'reps') return `${num(v)} reps`
  if (mode === 'assisted') return v === 0 ? 'Sin ayuda' : `${num(v)} kg`
  return `${num(v)} kg`
}

function Change({ mode, change, count }: { mode: Mode; change: number; count: number }) {
  if (count < 2) return <div className="text-xs muted">primer día</div>
  if (change === 0) return <div className="text-xs muted">igual que al empezar</div>
  const up = change > 0
  const what = mode === 'assisted' ? (up ? 'menos ayuda' : 'más ayuda') : ''
  return (
    <div className={`inline-flex items-center gap-0.5 text-xs font-semibold ${up ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
      {up ? <ArrowUp size={13} /> : <ArrowDown size={13} />}
      {num(Math.abs(change))} {unit(mode)} {what}
    </div>
  )
}

function points(entries: Entry[], mode: Mode) {
  return entries.map((e) => ({ name: shortDate(e.date), date: e.date, v: metric(mode, e.top), label: setText(mode, e.top) }))
}

/** Mini gráfica sin ejes: la forma de la progresión de un vistazo */
function Spark({ entries, mode, color }: { entries: Entry[]; mode: Mode; color: string }) {
  if (entries.length < 2) return <div className="h-12" />
  return (
    <div className="h-12" aria-hidden>
      <ResponsiveContainer>
        <LineChart data={points(entries, mode)} margin={{ top: 4, bottom: 4, left: 4, right: 4 }}>
          {/* en la máquina asistida menos ayuda es mejor: el eje va al revés para que subir sea mejorar */}
          <YAxis hide domain={['dataMin', 'dataMax']} reversed={mode === 'assisted'} />
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function Detail({ row }: { row: Row }) {
  const { ex, entries, sum } = row
  const data = points(entries, ex.mode)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Box label="Empezaste" value={value(ex.mode, sum.first)} />
        <Box label="Ahora" value={value(ex.mode, sum.last)} />
        <Box label="Récord" value={value(ex.mode, sum.best)} sub={shortDate(sum.bestDate)} />
      </div>
      {entries.length >= 2 ? (
        <div>
          <div className="h-56">
            <ResponsiveContainer>
              <LineChart data={data} margin={{ left: -16, right: 8, top: 12 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} minTickGap={16} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} reversed={ex.mode === 'assisted'} domain={ex.mode === 'assisted' ? [0, 'auto'] : ['auto', 'auto']} allowDecimals={false} />
                <Tooltip
                  formatter={(_v, _n, p) => [(p.payload as { label: string }).label, 'Mejor serie']}
                  labelFormatter={(_l, p) => (p?.[0] ? dayLabel((p[0].payload as { date: string }).date) : '')}
                />
                <Line type="monotone" dataKey="v" stroke={LINE} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: 'var(--color-white, #fff)' }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-center text-xs muted">
            {ex.mode === 'assisted' ? 'Kilos de ayuda de tu mejor serie (el eje va al revés: subir es necesitar menos ayuda)' : ex.mode === 'reps' ? 'Repeticiones de tu mejor serie de cada día' : 'Peso de tu mejor serie de cada día'}
          </p>
        </div>
      ) : (
        <Empty>Con dos días de este ejercicio verás aquí la gráfica.</Empty>
      )}
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {[...entries].reverse().map((e) => (
          <Link key={e.session_id} to={`/salud?dia=${e.date}`} className="block py-2.5">
            <div className="text-sm font-medium">{dayLabel(e.date)}</div>
            <div className="text-sm muted">{e.sets.map((s) => setText(ex.mode, s)).join(' · ')}</div>
          </Link>
        ))}
      </div>
    </div>
  )
}

function Box({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
      <div className="text-[11px] font-medium uppercase tracking-wide muted">{label}</div>
      <div className="font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-[11px] muted">{sub}</div>}
    </div>
  )
}

/* ---------- Peso corporal ---------- */
function BodyWeight() {
  const { data } = useStore()
  const [adding, setAdding] = useState(false)
  const list = [...data.weights].sort((a, b) => a.date.localeCompare(b.date))
  const last = list[list.length - 1]
  const first = list[0]
  const change = last && first ? Math.round((last.kg - first.kg) * 10) / 10 : 0
  return (
    <section className="card space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">Peso corporal</h2>
          {last ? (
            <p className="text-sm muted">
              <span className="text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">{num(last.kg)} kg</span> · {dayLabel(last.date)}
              {list.length > 1 && change !== 0 && ` · ${change > 0 ? '+' : '−'}${num(Math.abs(change))} kg desde el ${shortDate(first.date)}`}
            </p>
          ) : (
            <p className="text-sm muted">Apúntalo de vez en cuando y verás la evolución.</p>
          )}
        </div>
        <button className="btn-ghost shrink-0 px-3 py-1.5 text-sm" onClick={() => setAdding(true)}>
          <Plus size={16} /> Apuntar
        </button>
      </div>
      {list.length >= 2 && (
        <div className="h-36">
          <ResponsiveContainer>
            <LineChart data={list.map((w) => ({ name: shortDate(w.date), date: w.date, kg: w.kg }))} margin={{ left: -16, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeOpacity={0.15} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} minTickGap={16} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} domain={['dataMin - 1', 'dataMax + 1']} allowDecimals={false} />
              <Tooltip formatter={(v) => [`${num(Number(v))} kg`, 'Peso']} labelFormatter={(_l, p) => (p?.[0] ? dayLabel((p[0].payload as { date: string }).date) : '')} />
              <Line type="monotone" dataKey="kg" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <Sheet open={adding} onClose={() => setAdding(false)} title={`Peso · ${dayLabel(today())}`}>
        <WeightForm date={today()} onDone={() => setAdding(false)} />
      </Sheet>
    </section>
  )
}
