import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, Check, ChevronDown, ChevronLeft, ChevronRight, EllipsisVertical, GlassWater, Pill, Plus, Repeat, Scale, StickyNote, Syringe, Trophy, X, Zap } from 'lucide-react'
import { today } from '../../../core/format'
import { DeleteButton, Sheet } from '../../../core/ui'
import { addDays, dayLabel, exerciseOrder, isRecord, liters, moveSets, num, previousEntry, recentRoutines, setText, setsBefore, suggest, type Effort } from '../calc'
import { db } from '../db'
import { useStore } from '../store'
import type { Daily, Exercise, WorkSet } from '../types'
import { ErrorBanner, MuscleTag, muscleColor, SetSteppers, Toast, useToast } from '../components/bits'
import { ExercisePicker } from '../components/ExercisePicker'

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Ejercicios elegidos para el entreno de un día que aún no tienen series (se guardan en este navegador) */
function usePlan(date: string): [string[], (ids: string[]) => void] {
  const KEY = 'econom:health:plan'
  const read = (): Record<string, string[]> => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
      return v && typeof v === 'object' ? v : {}
    } catch {
      return {}
    }
  }
  const [plan, setPlan] = useState<string[]>(() => read()[date] ?? [])
  const [forDate, setForDate] = useState(date)
  if (forDate !== date) {
    setForDate(date)
    setPlan(read()[date] ?? [])
  }
  const save = (ids: string[]) => {
    setPlan(ids)
    try {
      // solo los últimos días: es un apunte temporal
      const all = { ...read(), [date]: ids }
      const keep = Object.keys(all).sort().slice(-7)
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep.map((k) => [k, all[k]]))))
    } catch {
      /* sin almacenamiento: el plan dura mientras la página esté abierta */
    }
  }
  return [plan, save]
}

export function TodayPage() {
  const { data, error, clearError } = useStore()
  const [params, setParams] = useSearchParams()
  const now = today()
  const raw = params.get('dia')
  const date = raw && DATE.test(raw) && raw <= now ? raw : now
  const isToday = date === now
  const go = (d: string) => setParams(d >= now ? {} : { dia: d }, { replace: true })

  const [plan, setPlan] = usePlan(date)
  const [picking, setPicking] = useState(false)
  const [toast, showToast] = useToast()

  const session = data.sessions.find((s) => s.date === date)
  const daySets = useMemo(() => (session ? data.sets.filter((s) => s.session_id === session.id) : []), [data.sets, session])
  const started = exerciseOrder(daySets)
  const order = [...started, ...plan.filter((id) => !started.includes(id))]
  const exById = new Map(data.exercises.map((e) => [e.id, e]))
  const cards = order.map((id) => exById.get(id)).filter((e): e is Exercise => !!e)
  const routines = cards.length ? [] : recentRoutines(data.sessions, data.sets, date)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{isToday ? 'Hoy' : dayLabel(date)}</h1>
          {!isToday && (
            <button className="text-sm font-medium text-indigo-600 dark:text-indigo-400" onClick={() => go(now)}>
              Volver a hoy
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button className="btn-ghost p-2" onClick={() => go(addDays(date, -1))} aria-label="Día anterior">
            <ChevronLeft size={20} />
          </button>
          <input
            type="date"
            className="input w-auto py-2 text-sm"
            value={date}
            max={now}
            onChange={(e) => DATE.test(e.target.value) && go(e.target.value)}
            aria-label="Elegir día"
          />
          <button className="btn-ghost p-2" onClick={() => go(addDays(date, 1))} disabled={isToday} aria-label="Día siguiente">
            <ChevronRight size={20} />
          </button>
        </div>
      </div>

      <ErrorBanner error={error} onClose={clearError} />
      <DailyCard date={date} />

      {cards.map((ex) => (
        <ExerciseCard
          key={ex.id}
          ex={ex}
          date={date}
          sets={daySets.filter((s) => s.exercise_id === ex.id).sort((a, b) => a.position - b.position)}
          onUnplan={() => setPlan(plan.filter((id) => id !== ex.id))}
          onMoved={(to) => {
            setPlan(plan.filter((id) => id !== ex.id && id !== to?.id))
            showToast(to ? `Series pasadas a ${to.name}` : `${ex.name} quitado del día`)
          }}
          toast={showToast}
        />
      ))}

      {routines.length > 0 && <Routines routines={routines} exById={exById} onLoad={(ids) => setPlan(ids.filter((id) => !exById.get(id)?.archived))} />}

      <button className="btn-primary w-full py-3" onClick={() => setPicking(true)}>
        <Plus size={20} /> Ejercicio
      </button>

      {session && (
        <SessionNote
          key={`${session.id}:${session.note}`}
          id={session.id}
          note={session.note}
          sets={daySets.length}
          onDeleted={() => {
            setPlan([])
            showToast('Entreno del día borrado')
          }}
        />
      )}

      <Sheet open={picking} onClose={() => setPicking(false)} title="Añadir ejercicio">
        <ExercisePicker
          exclude={order}
          onPick={(e) => {
            setPlan([...plan.filter((id) => id !== e.id), e.id])
            setPicking(false)
          }}
        />
      </Sheet>
      <Toast text={toast} />
      {!data.exercises.length && !cards.length && (
        <p className="text-center text-sm muted">Empieza creando tu primer ejercicio, o importa tu historial en Ajustes.</p>
      )}
    </div>
  )
}

/* ---------- Ejercicio del día: series hechas + la siguiente lista para guardar ---------- */
function ExerciseCard({
  ex,
  date,
  sets,
  onUnplan,
  onMoved,
  toast,
}: {
  ex: Exercise
  date: string
  sets: WorkSet[]
  onUnplan: () => void
  /** las series se han pasado a otro ejercicio (o se han borrado, con null) */
  onMoved: (to: Exercise | null) => void
  toast: (t: string) => void
}) {
  const { data, run, ensureSession } = useStore()
  const suggestion = suggest(ex, date, data.sessions, data.sets)
  const [draft, setDraft] = useState<Effort | null>(null)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<WorkSet | null>(null)
  const [menu, setMenu] = useState(false)
  const cur = draft ?? suggestion
  const prev = previousEntry(ex.id, ex.mode, date, data.sessions, data.sets)
  const earlier = setsBefore(ex.id, date, data.sessions, data.sets)
  const next = sets.reduce((m, s) => Math.max(m, s.position), 0) + 1

  async function add() {
    if (saving || next > 100) return
    setSaving(true)
    const effort = { reps: cur.reps, weight: ex.mode === 'reps' ? null : cur.weight }
    const record = isRecord(ex.mode, effort, [...earlier, ...sets]) && earlier.length > 0
    const ok = await run(async () => {
      const session_id = await ensureSession(date)
      await db.insert('sets', [{ session_id, exercise_id: ex.id, position: next, ...effort, note: '' }])
    })
    setSaving(false)
    if (!ok) return
    setDraft(null)
    toast(record ? `🏆 ¡Récord en ${ex.name}!` : `Serie ${next} guardada`)
  }

  return (
    <section className="card relative space-y-3 overflow-hidden">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: muscleColor(ex.muscle) }} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{ex.name}</h2>
          <MuscleTag muscle={ex.muscle} />
        </div>
        {sets.length === 0 ? (
          <button className="rounded-full p-1.5 muted hover:bg-slate-100 dark:hover:bg-slate-800" onClick={onUnplan} aria-label={`Quitar ${ex.name}`}>
            <X size={18} />
          </button>
        ) : (
          <button className="rounded-full p-1.5 muted hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setMenu(true)} aria-label={`Opciones de ${ex.name}`}>
            <EllipsisVertical size={18} />
          </button>
        )}
      </div>
      {prev && (
        <p className="text-xs muted">
          <span className="font-medium">Último día ({dayLabel(prev.date)}):</span> {prev.sets.map((s) => setText(ex.mode, s)).join(' · ')}
        </p>
      )}
      {sets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {sets.map((s) => {
            const rec = isRecord(ex.mode, s, earlier)
            return (
              <button
                key={s.id}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium tabular-nums ${rec ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' : 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'}`}
                onClick={() => setEditing(s)}
                aria-label={`Editar serie ${s.position}`}
              >
                <span className="text-xs opacity-60">{s.position}</span> {setText(ex.mode, s)}
                {rec && <Trophy size={14} aria-label="Récord" />}
                {s.note && <StickyNote size={13} className="opacity-60" aria-label="Con nota" />}
              </button>
            )
          })}
        </div>
      )}
      {sets.length > 0 && <p className="-mt-1 text-xs muted">Toca una serie para cambiarla o borrarla.</p>}
      <SetSteppers mode={ex.mode} step={ex.step} reps={cur.reps} weight={cur.weight} onChange={setDraft} />
      <button className="btn-primary w-full" onClick={add} disabled={saving || cur.reps <= 0}>
        <Check size={18} /> Guardar serie {next}
      </button>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={`${ex.name} · serie ${editing?.position ?? ''}`}>
        {editing && <EditSet ex={ex} set={editing} onDone={() => setEditing(null)} />}
      </Sheet>
      <Sheet open={menu} onClose={() => setMenu(false)} title={ex.name}>
        {menu && <CardMenu ex={ex} sets={sets} onMoved={onMoved} onDone={() => setMenu(false)} />}
      </Sheet>
    </section>
  )
}

/** Borra el entreno del día si se ha quedado sin series y sin nota */
async function dropIfEmpty(sessionId: string, removed: string[], all: WorkSet[], note: string | undefined) {
  const gone = new Set(removed)
  const left = all.some((s) => s.session_id === sessionId && !gone.has(s.id))
  if (!left && !note) await db.remove('sessions', sessionId)
}

/** Opciones de un ejercicio ya empezado: pasar sus series a otro (si te equivocaste) o quitarlo del día */
function CardMenu({ ex, sets, onMoved, onDone }: { ex: Exercise; sets: WorkSet[]; onMoved: (to: Exercise | null) => void; onDone: () => void }) {
  const { data, run } = useStore()
  const [picking, setPicking] = useState(false)
  const sessionId = sets[0]?.session_id
  const session = data.sessions.find((s) => s.id === sessionId)
  const n = sets.length

  if (picking)
    return (
      <div className="space-y-3">
        <p className="text-sm muted">
          Elige el ejercicio correcto. {n === 1 ? 'La serie se pasa' : `Las ${n} series se pasan`} a ese ejercicio tal cual; luego puedes retocarlas.
        </p>
        <ExercisePicker
          exclude={[ex.id]}
          onPick={(to) =>
            run(async () => {
              const toSets = data.sets.filter((s) => s.session_id === sessionId && s.exercise_id === to.id)
              for (const m of moveSets(sets, to.mode, toSets)) await db.update('sets', m.id, { exercise_id: to.id, position: m.position, weight: m.weight })
            }).then((ok) => {
              if (ok) onMoved(to)
              onDone()
            })
          }
        />
      </div>
    )

  return (
    <div className="space-y-3">
      <button className="btn-ghost w-full justify-start" onClick={() => setPicking(true)}>
        <ArrowLeftRight size={18} /> Cambiar a otro ejercicio
      </button>
      <div className="flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 dark:bg-rose-950/30">
        <div className="text-sm">
          <div className="font-medium">Quitar del día</div>
          <div className="muted">Borra {n === 1 ? 'su serie' : `sus ${n} series`} de este día. El ejercicio sigue en tu lista.</div>
        </div>
        <DeleteButton
          label={`Quitar ${ex.name} del día`}
          onConfirm={() =>
            run(async () => {
              for (const s of sets) await db.remove('sets', s.id)
              if (sessionId) await dropIfEmpty(sessionId, sets.map((s) => s.id), data.sets, session?.note)
            }).then((ok) => {
              if (ok) onMoved(null)
              onDone()
            })
          }
        />
      </div>
    </div>
  )
}

function EditSet({ ex, set, onDone }: { ex: Exercise; set: WorkSet; onDone: () => void }) {
  const { data, run } = useStore()
  const [v, setV] = useState<Effort>({ reps: set.reps, weight: set.weight })
  const [note, setNote] = useState(set.note)
  const session = data.sessions.find((s) => s.id === set.session_id)
  return (
    <div className="space-y-4">
      <SetSteppers mode={ex.mode} step={ex.step} reps={v.reps} weight={v.weight} onChange={setV} />
      <div>
        <label className="label" htmlFor="set-note">Nota</label>
        <input id="set-note" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ha costado, muy ligero…" />
      </div>
      <div className="flex gap-2">
        <button
          className="btn-primary flex-1"
          onClick={() =>
            run(() => db.update('sets', set.id, { reps: v.reps, weight: ex.mode === 'reps' ? null : v.weight, note: note.trim() })).then(onDone)
          }
        >
          Guardar
        </button>
        <DeleteButton
          label="Borrar serie"
          onConfirm={() =>
            run(async () => {
              await db.remove('sets', set.id)
              // un día sin series ni nota no es un entreno
              await dropIfEmpty(set.session_id, [set.id], data.sets, session?.note)
            }).then(onDone)
          }
        />
      </div>
    </div>
  )
}

/* ---------- Checks del día: pastilla, insulina, creatina, peso y agua ---------- */
type Checks = Pick<Daily, 'creatine' | 'pill' | 'insulin' | 'water'>
type CheckKey = 'pill' | 'insulin' | 'creatine'

const CHECKS: { key: CheckKey; label: string; when?: string; icon: typeof Pill; on: string; off: string }[] = [
  {
    key: 'pill',
    label: 'Pastilla',
    when: 'mañana',
    icon: Pill,
    on: 'bg-rose-500 text-white shadow-sm shadow-rose-500/30',
    off: 'bg-rose-50 text-rose-900 ring-1 ring-rose-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-0',
  },
  {
    key: 'insulin',
    label: 'Insulina lenta',
    when: 'noche',
    icon: Syringe,
    on: 'bg-red-600 text-white shadow-sm shadow-red-600/30',
    off: 'bg-red-50 text-red-900 ring-1 ring-red-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-0',
  },
  {
    key: 'creatine',
    label: 'Creatina',
    icon: Zap,
    on: 'bg-orange-600 text-white shadow-sm shadow-orange-600/30',
    off: 'bg-orange-50 text-orange-900 ring-1 ring-orange-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-0',
  },
]

function DailyCard({ date }: { date: string }) {
  const { data, run } = useStore()
  const saved = data.daily.find((d) => d.date === date)
  const [local, setLocal] = useState<(Checks & { date: string }) | null>(null)
  const cur: Checks =
    local?.date === date ? local : { creatine: saved?.creatine ?? false, pill: saved?.pill ?? false, insulin: saved?.insulin ?? false, water: saved?.water ?? 0 }
  const { water_goal: goal, water_glass_ml: ml } = data.settings
  const [weighing, setWeighing] = useState(false)
  const lastWeight = [...data.weights].filter((w) => w.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0]
  const todayWeight = lastWeight?.date === date ? lastWeight : undefined

  // se ve al instante; se deja de usar el valor local cuando termina el último guardado
  const pending = useRef(0)
  function save(next: Checks) {
    const row = { date, creatine: next.creatine, pill: next.pill, insulin: next.insulin, water: Math.max(0, Math.min(50, next.water)) }
    setLocal(row)
    const mine = ++pending.current
    run(() => db.insert('daily', [row])).then(() => mine === pending.current && setLocal(null))
  }
  const glasses = Math.max(goal, cur.water)

  return (
    <section className="card space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {CHECKS.map(({ key, label, when, icon: Icon, on, off }) => (
          <button
            key={key}
            className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-sm font-medium transition active:scale-[.98] ${cur[key] ? on : off}`}
            onClick={() => save({ ...cur, [key]: !cur[key] })}
            aria-pressed={cur[key]}
          >
            {cur[key] ? <Check size={18} className="shrink-0" /> : <Icon size={18} className="shrink-0" />}
            <span className="min-w-0 leading-tight">
              {label}
              {when && <span className="block text-xs font-normal opacity-75">{when}</span>}
            </span>
          </button>
        ))}
        <button
          className="flex items-center gap-2 rounded-2xl bg-sky-50 px-3 py-2.5 text-left text-sm font-medium text-sky-900 ring-1 ring-sky-200 transition active:scale-[.98] dark:bg-slate-800 dark:text-slate-200 dark:ring-0"
          onClick={() => setWeighing(true)}
        >
          <Scale size={18} className="shrink-0" />
          <span className="min-w-0 leading-tight">
            {todayWeight ? `${num(todayWeight.kg)} kg` : 'Peso'}
            {!todayWeight && lastWeight && <span className="block text-xs font-normal opacity-75">{num(lastWeight.kg)} kg el {dayLabel(lastWeight.date).split(' ')[1]}</span>}
          </span>
        </button>
      </div>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between text-sm">
          <span className="font-medium">Agua</span>
          <span className={`tabular-nums ${cur.water >= goal ? 'font-semibold text-sky-600 dark:text-sky-400' : 'muted'}`}>
            {num(liters(cur.water, ml))} / {num(liters(goal, ml))} L
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {Array.from({ length: glasses }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${n <= cur.water ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/30' : 'bg-sky-50 text-sky-300 dark:bg-slate-800 dark:text-slate-500'}`}
              onClick={() => save({ ...cur, water: cur.water === n ? n - 1 : n })}
              aria-label={`${n} ${n === 1 ? 'vaso' : 'vasos'}`}
              aria-pressed={n <= cur.water}
            >
              <GlassWater size={20} />
            </button>
          ))}
          {cur.water >= goal && (
            <button className="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-sky-300 text-sky-500 dark:border-slate-700 dark:text-slate-400" onClick={() => save({ ...cur, water: cur.water + 1 })} aria-label="Un vaso más">
              <Plus size={18} />
            </button>
          )}
        </div>
      </div>
      <Sheet open={weighing} onClose={() => setWeighing(false)} title={`Peso · ${dayLabel(date)}`}>
        <WeightForm date={date} onDone={() => setWeighing(false)} />
      </Sheet>
    </section>
  )
}

export function WeightForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { data, run } = useStore()
  const existing = data.weights.find((w) => w.date === date)
  const last = [...data.weights].sort((a, b) => b.date.localeCompare(a.date))[0]
  const [kg, setKg] = useState(existing ? num(existing.kg) : last ? num(last.kg) : '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [err, setErr] = useState('')
  function save() {
    const n = Number(kg.replace(',', '.'))
    if (!(n >= 20 && n <= 400)) return setErr('Pon un peso entre 20 y 400 kg.')
    run(() => db.insert('weights', [{ date, kg: Math.round(n * 100) / 100, note: note.trim() }])).then(onDone)
  }
  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="w-kg">Kilos</label>
        <input id="w-kg" className="input text-lg" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="85,9" />
      </div>
      <div>
        <label className="label" htmlFor="w-note">Nota</label>
        <input id="w-note" className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Con ropa, en ayunas…" />
      </div>
      {err && <p className="text-sm text-rose-600 dark:text-rose-400">{err}</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1" onClick={save}>Guardar</button>
        {existing && <DeleteButton label="Borrar peso" onConfirm={() => run(() => db.remove('weights', existing.id)).then(onDone)} />}
      </div>
    </div>
  )
}

/* ---------- Nota del entreno ---------- */
function SessionNote({ id, note, sets, onDeleted }: { id: string; note: string; sets: number; onDeleted: () => void }) {
  const { run } = useStore()
  const [text, setText] = useState(note)
  const dirty = text.trim() !== note
  return (
    <div className="card space-y-2">
      <label className="label" htmlFor="ses-note">Nota del entreno</label>
      <textarea id="ses-note" className="input min-h-16" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="Cómo te has sentido, pulsaciones…" />
      {dirty && (
        <button className="btn-ghost w-full" onClick={() => run(() => db.update('sessions', id, { note: text.trim() }))}>
          Guardar nota
        </button>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2 dark:border-slate-800">
        <span className="text-sm muted">
          Borrar el entreno de este día{sets ? ` (${sets} ${sets === 1 ? 'serie' : 'series'})` : ''}
        </span>
        <DeleteButton label="Borrar el entreno de este día" onConfirm={() => run(() => db.remove('sessions', id)).then((ok) => ok && onDeleted())} />
      </div>
    </div>
  )
}

/** Repetir un entreno anterior: plegado para que no ocupe pantalla ni se toque sin querer */
function Routines({
  routines,
  exById,
  onLoad,
}: {
  routines: ReturnType<typeof recentRoutines>
  exById: Map<string, Exercise>
  onLoad: (ids: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
      <button className="flex w-full items-center gap-2 px-3 py-2 text-sm font-medium muted" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Repeat size={16} /> Repetir un entreno anterior
        <ChevronDown size={16} className={`ml-auto transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-2 px-3 pb-3">
          {routines.map(({ session: s, exerciseIds }) => {
            const names = exerciseIds.map((id) => exById.get(id)?.name).filter(Boolean)
            const groups = [...new Set(exerciseIds.map((id) => exById.get(id)?.muscle).filter(Boolean))] as string[]
            return (
              <div key={s.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/60">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-medium">{dayLabel(s.date)}</span>
                    {groups.map((g) => (
                      <MuscleTag key={g} muscle={g} />
                    ))}
                  </div>
                  <div className="truncate text-xs muted">{names.join(' · ')}</div>
                </div>
                <button className="btn-ghost shrink-0 px-3 py-1.5 text-sm" onClick={() => onLoad(exerciseIds)} aria-label={`Cargar el entreno del ${dayLabel(s.date)}`}>
                  Cargar
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
